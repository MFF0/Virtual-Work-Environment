import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { transcribeAudio } from "./_core/voiceTranscription";
import { storagePut } from "./storage";
import * as db from "./db";
import * as agents from "./agents";

/** Safely parse a JSON column that may be a string, already-parsed array, or null */
function parseJsonField(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try { const parsed = JSON.parse(val); return Array.isArray(parsed) ? parsed : []; }
    catch { return []; }
  }
  return [];
}

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ─── Student Profile ───
  profile: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      return db.getOrCreateProfile(ctx.user.id);
    }),
    update: protectedProcedure
      .input(z.object({
        readinessLevel: z.enum(["not_ready", "intern_ready", "coop_ready"]).optional(),
        interviewCompleted: z.boolean().optional(),
        onboardingCompleted: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await db.updateProfile(ctx.user.id, input);
        return db.getOrCreateProfile(ctx.user.id);
      }),
    reset: protectedProcedure.mutation(async ({ ctx }) => {
      await db.resetStudentData(ctx.user.id);
      return { success: true };
    }),

    stats: protectedProcedure.query(async ({ ctx }) => {
      const allTasks = await db.getUserTasks(ctx.user.id);
      const evals = await db.getUserEvaluations(ctx.user.id);
      const completedTasks = allTasks.filter(t => t.status === "completed");
      const avgScores = evals.length > 0 ? {
        correctness: evals.reduce((s, e) => s + e.correctness, 0) / evals.length,
        structure: evals.reduce((s, e) => s + e.structure, 0) / evals.length,
        reasoning: evals.reduce((s, e) => s + e.reasoning, 0) / evals.length,
        completeness: evals.reduce((s, e) => s + e.completeness, 0) / evals.length,
        professionalism: evals.reduce((s, e) => s + e.professionalism, 0) / evals.length,
        overall: evals.reduce((s, e) => s + e.overallScore, 0) / evals.length,
      } : null;

      return {
        totalTasks: allTasks.length,
        completedTasks: completedTasks.length,
        pendingTasks: allTasks.filter(t => t.status === "pending" || t.status === "in_progress").length,
        submittedTasks: allTasks.filter(t => t.status === "submitted" || t.status === "under_review").length,
        totalEvaluations: evals.length,
        averageScores: avgScores,
        recentEvaluations: evals.slice(0, 5),
      };
    }),
  }),

  // ─── Interview ───
  interview: router({
    start: protectedProcedure.mutation(async ({ ctx }) => {
      const interview = await db.createInterview(ctx.user.id);
      if (!interview) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create interview" });
      return {
        interviewId: interview.id,
        question: agents.INTERVIEW_QUESTIONS[0].question,
        questionIndex: 0,
        totalQuestions: agents.INTERVIEW_QUESTIONS.length,
      };
    }),

    getLatest: protectedProcedure.query(async ({ ctx }) => {
      return db.getLatestInterview(ctx.user.id);
    }),

    submitAnswer: protectedProcedure
      .input(z.object({
        interviewId: z.number(),
        answer: z.string().min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        const interview = await db.getInterview(input.interviewId);
        if (!interview) throw new TRPCError({ code: "NOT_FOUND", message: "Interview not found" });
        if (interview.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        if (interview.status === "completed") throw new TRPCError({ code: "BAD_REQUEST", message: "Interview already completed" });

        const currentQ = agents.INTERVIEW_QUESTIONS[interview.currentQuestionIndex];
        if (!currentQ) throw new TRPCError({ code: "BAD_REQUEST", message: "No more questions" });

        const transcript = Array.isArray(interview.transcript) ? [...interview.transcript] : [];
        transcript.push({ role: "interviewer", content: currentQ.question, timestamp: Date.now() });
        transcript.push({ role: "user", content: input.answer, timestamp: Date.now() });

        const nextIndex = interview.currentQuestionIndex + 1;
        const isLast = nextIndex >= agents.INTERVIEW_QUESTIONS.length;

        // Get acknowledgment from HR agent
        const acknowledgment = await agents.getInterviewFollowUp(currentQ.question, input.answer);
        transcript.push({ role: "interviewer", content: acknowledgment, timestamp: Date.now() });

        if (isLast) {
          // Evaluate the interview
          const evaluation = await agents.evaluateInterview(transcript);
          await db.updateInterview(interview.id, {
            transcript,
            currentQuestionIndex: nextIndex,
            status: "completed",
            scores: evaluation.scores,
            feedback: evaluation.feedback,
            completedAt: new Date(),
          });
          // Update profile
          await db.updateProfile(ctx.user.id, { interviewCompleted: true });
          // Seed workspace and tasks
          await db.seedWorkspaceFiles(ctx.user.id);
          await db.seedInitialTasks(ctx.user.id);

          return {
            completed: true,
            acknowledgment,
            scores: evaluation.scores,
            feedback: evaluation.feedback,
            nextQuestion: null,
            questionIndex: nextIndex,
            totalQuestions: agents.INTERVIEW_QUESTIONS.length,
          };
        }

        await db.updateInterview(interview.id, {
          transcript,
          currentQuestionIndex: nextIndex,
        });

        return {
          completed: false,
          acknowledgment,
          scores: null,
          feedback: null,
          nextQuestion: agents.INTERVIEW_QUESTIONS[nextIndex].question,
          questionIndex: nextIndex,
          totalQuestions: agents.INTERVIEW_QUESTIONS.length,
        };
      }),

    transcribe: protectedProcedure
      .input(z.object({
        audioUrl: z.string(),
        language: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const result = await transcribeAudio({
          audioUrl: input.audioUrl,
          language: input.language || "en",
          prompt: "Transcribe this interview response",
        });
        if ("error" in result) {
          throw new TRPCError({ code: "BAD_REQUEST", message: result.error });
        }
        return { text: result.text };
      }),

    uploadAudio: protectedProcedure
      .input(z.object({
        audioBase64: z.string(),
        mimeType: z.string().default("audio/webm"),
      }))
      .mutation(async ({ ctx, input }) => {
        const buffer = Buffer.from(input.audioBase64, "base64");
        const ext = input.mimeType.includes("webm") ? "webm" : input.mimeType.includes("mp3") ? "mp3" : "wav";
        const key = `interviews/${ctx.user.id}/${Date.now()}.${ext}`;
        const { url } = await storagePut(key, buffer, input.mimeType);
        return { url };
      }),
  }),

  // ─── Tasks ───
  tasks: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const profile = await db.getOrCreateProfile(ctx.user.id);
      if (profile?.interviewCompleted) {
        // Ensure workspace and tasks are seeded
        await db.seedWorkspaceFiles(ctx.user.id);
        await db.seedInitialTasks(ctx.user.id);
      }
      const rawTasks = await db.getUserTasks(ctx.user.id);
      // Ensure JSON fields are properly parsed arrays (not double-encoded strings)
      return rawTasks.map(t => ({
        ...t,
        deliverables: parseJsonField(t.deliverables),
        acceptanceCriteria: parseJsonField(t.acceptanceCriteria),
        linkedFiles: parseJsonField(t.linkedFiles),
      }));
    }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const task = await db.getTask(input.id);
        if (!task) throw new TRPCError({ code: "NOT_FOUND" });
        return { ...task, deliverables: parseJsonField(task.deliverables), acceptanceCriteria: parseJsonField(task.acceptanceCriteria), linkedFiles: parseJsonField(task.linkedFiles) };
      }),

    updateStatus: protectedProcedure
      .input(z.object({
        id: z.number(),
        status: z.enum(["pending", "in_progress", "submitted", "under_review", "revision_needed", "completed"]),
      }))
      .mutation(async ({ input }) => {
        await db.updateTask(input.id, {
          status: input.status,
          completedAt: input.status === "completed" ? new Date() : undefined,
        });
        const task = await db.getTask(input.id);
        return task ? { ...task, deliverables: parseJsonField(task.deliverables), acceptanceCriteria: parseJsonField(task.acceptanceCriteria), linkedFiles: parseJsonField(task.linkedFiles) } : task;
      }),

    generateNew: protectedProcedure.mutation(async ({ ctx }) => {
      const profile = await db.getOrCreateProfile(ctx.user.id);
      const existingTasks = await db.getUserTasks(ctx.user.id);
      const completedCount = existingTasks.filter(t => t.status === "completed").length;

      const taskData = await agents.generateTask(completedCount, profile?.readinessLevel || "not_ready");

      // Create linked workspace files
      const linkedFilePaths: string[] = [];
      if (taskData.linkedFiles && taskData.linkedFiles.length > 0) {
        for (const file of taskData.linkedFiles) {
          // Check if file already exists
          const existing = await db.getFileByPath(ctx.user.id, file.path);
          if (!existing) {
            // Ensure parent directory exists
            const parentDir = await db.getFileByPath(ctx.user.id, file.parentPath);
            if (!parentDir) {
              const parentName = file.parentPath.split("/").pop() || file.parentPath;
              const grandParent = file.parentPath.substring(0, file.parentPath.lastIndexOf("/")) || "/";
              await db.createFile({
                userId: ctx.user.id,
                path: file.parentPath,
                name: parentName,
                isDirectory: true,
                parentPath: grandParent,
              });
            }
            await db.createFile({
              userId: ctx.user.id,
              path: file.path,
              name: file.name,
              isDirectory: false,
              content: file.content,
              parentPath: file.parentPath,
            });
          }
          linkedFilePaths.push(file.path);
        }
      }

      const newTask = await db.createTask({
        userId: ctx.user.id,
        title: taskData.title,
        description: taskData.description,
        priority: taskData.priority as any,
        deliverables: taskData.deliverables as any,
        acceptanceCriteria: taskData.acceptanceCriteria as any,
        linkedFiles: linkedFilePaths as any,
        deadlineAt: new Date(Date.now() + taskData.deadlineDays * 24 * 60 * 60 * 1000),
        assignedBy: "Sarah Chen",
        orderIndex: existingTasks.length,
      });

      return newTask ? { ...newTask, deliverables: parseJsonField(newTask.deliverables), acceptanceCriteria: parseJsonField(newTask.acceptanceCriteria), linkedFiles: parseJsonField(newTask.linkedFiles) } : newTask;
    }),
  }),

  // ─── Workspace Files ───
  files: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const profile = await db.getOrCreateProfile(ctx.user.id);
      if (profile?.interviewCompleted) {
        await db.seedWorkspaceFiles(ctx.user.id);
      }
      return db.getUserFiles(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const file = await db.getFile(input.id);
        if (!file) throw new TRPCError({ code: "NOT_FOUND" });
        return file;
      }),

    getByPath: protectedProcedure
      .input(z.object({ path: z.string() }))
      .query(async ({ ctx, input }) => {
        const file = await db.getFileByPath(ctx.user.id, input.path);
        if (!file) throw new TRPCError({ code: "NOT_FOUND" });
        return file;
      }),

    create: protectedProcedure
      .input(z.object({
        path: z.string(),
        name: z.string(),
        isDirectory: z.boolean().default(false),
        content: z.string().optional(),
        parentPath: z.string().default("/"),
      }))
      .mutation(async ({ ctx, input }) => {
        return db.createFile({
          userId: ctx.user.id,
          path: input.path,
          name: input.name,
          isDirectory: input.isDirectory,
          content: input.content || "",
          parentPath: input.parentPath,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        content: z.string(),
      }))
      .mutation(async ({ input }) => {
        await db.updateFile(input.id, { content: input.content });
        return db.getFile(input.id);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await db.deleteFile(input.id);
        return { success: true };
      }),
  }),

  // ─── Submissions ───
  submissions: router({
    submit: protectedProcedure
      .input(z.object({
        taskId: z.number(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const task = await db.getTask(input.taskId);
        if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });

        // Get only the task-linked files for review (not all workspace files)
        const linkedPaths = Array.isArray(task.linkedFiles) ? task.linkedFiles as string[] : [];
        let fileSnapshots: Array<{ path: string; content: string }>;
        if (linkedPaths.length > 0) {
          const linkedFiles = await db.getFilesByPaths(ctx.user.id, linkedPaths);
          fileSnapshots = linkedFiles
            .filter(f => !f.isDirectory && f.content)
            .map(f => ({ path: f.path, content: f.content || "" }));
        } else {
          // Fallback: snapshot all files if no linked files specified
          const allFiles = await db.getUserFiles(ctx.user.id);
          fileSnapshots = allFiles
            .filter(f => !f.isDirectory && f.content)
            .map(f => ({ path: f.path, content: f.content || "" }));
        }

        const submission = await db.createSubmission({
          userId: ctx.user.id,
          taskId: input.taskId,
          snapshotFiles: fileSnapshots as any,
          notes: input.notes || null,
        });

        // Update task status
        await db.updateTask(input.taskId, { status: "under_review" });

        // Trigger AI review
        const criteria = Array.isArray(task.acceptanceCriteria)
          ? task.acceptanceCriteria as string[]
          : [];

        const review = await agents.reviewSubmission(
          task.title,
          task.description,
          criteria,
          fileSnapshots
        );

        if (submission) {
          // Create evaluation
          await db.createEvaluation({
            userId: ctx.user.id,
            submissionId: submission.id,
            taskId: input.taskId,
            correctness: review.correctness,
            structure: review.structure,
            reasoning: review.reasoning,
            completeness: review.completeness,
            professionalism: review.professionalism,
            overallScore: review.overallScore,
            feedback: review.feedback,
            dimensionFeedback: review.dimensionFeedback as any,
          });

          // Update submission status
          await db.updateSubmission(submission.id, {
            status: review.status === "accepted" ? "accepted" : "revision_needed",
            reviewedAt: new Date(),
          });

          // Update task status
          await db.updateTask(input.taskId, {
            status: review.status === "accepted" ? "completed" : "revision_needed",
            completedAt: review.status === "accepted" ? new Date() : undefined,
          });

          // Update readiness level based on completed tasks
          if (review.status === "accepted") {
            const allTasks = await db.getUserTasks(ctx.user.id);
            const completedCount = allTasks.filter(t => t.status === "completed").length;
            if (completedCount >= 4) {
              await db.updateProfile(ctx.user.id, { readinessLevel: "coop_ready" });
            } else if (completedCount >= 2) {
              await db.updateProfile(ctx.user.id, { readinessLevel: "intern_ready" });
            }
          }
        }

        return { submission, review };
      }),

    getForTask: protectedProcedure
      .input(z.object({ taskId: z.number() }))
      .query(async ({ input }) => {
        return db.getTaskSubmissions(input.taskId);
      }),

    getEvaluation: protectedProcedure
      .input(z.object({ submissionId: z.number() }))
      .query(async ({ input }) => {
        return db.getSubmissionEvaluation(input.submissionId);
      }),
  }),

  // ─── Messages ───
  messages: router({
    getChannel: protectedProcedure
      .input(z.object({
        channel: z.enum(["manager", "client", "senior_consultant", "system"]),
      }))
      .query(async ({ ctx, input }) => {
        return db.getChannelMessages(ctx.user.id, input.channel);
      }),

    send: protectedProcedure
      .input(z.object({
        channel: z.enum(["manager", "client", "senior_consultant"]),
        content: z.string().min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        const userName = ctx.user.name || "Consultant";

        // Save user message
        await db.createMessage({
          userId: ctx.user.id,
          channel: input.channel,
          senderName: userName,
          senderRole: "Junior Consultant",
          isFromUser: true,
          content: input.content,
        });

        // Get message history for context
        const history = await db.getChannelMessages(ctx.user.id, input.channel);
        const historyForAgent = history.map(m => ({
          role: m.isFromUser ? "user" : "assistant",
          content: m.content,
          senderName: m.senderName,
        }));

        // Get AI agent response
        const agentResponse = await agents.getAgentChatResponse(
          input.channel,
          historyForAgent,
          input.content
        );

        const agentNames: Record<string, { name: string; role: string }> = {
          manager: { name: "Sarah Chen", role: "Senior Manager" },
          client: { name: "James Morrison", role: "VP of Product, DataFlow Inc." },
          senior_consultant: { name: "Dr. Alex Rivera", role: "Senior Technical Consultant" },
        };

        const agent = agentNames[input.channel] || agentNames.manager;

        // Save agent response
        const agentMsg = await db.createMessage({
          userId: ctx.user.id,
          channel: input.channel,
          senderName: agent.name,
          senderRole: agent.role,
          isFromUser: false,
          content: agentResponse,
        });

        return { userMessage: input.content, agentResponse: agentMsg };
      }),

    getRecent: protectedProcedure.query(async ({ ctx }) => {
      return db.getRecentMessages(ctx.user.id, 20);
    }),
  }),
});

export type AppRouter = typeof appRouter;
