import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { transcribeAudio } from "./_core/voiceTranscription";
import { storagePut, storageGet } from "./storage";
import { invokeLLM } from "./_core/llm";
import * as db from "./db";
import * as agents from "./agents";
import * as orchestrator from "./orchestrator";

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

        // Get acknowledgment from HR agent (via orchestrator)
        const turnResult = await orchestrator.conductInterviewTurn(currentQ.question, input.answer, transcript);
        const acknowledgment = turnResult.followUp;
        transcript.push({ role: "interviewer", content: acknowledgment, timestamp: Date.now() });

        if (isLast) {
          // Evaluate the interview (via orchestrator — fires InterviewCompleted event)
          const evaluation = await orchestrator.evaluateInterview(ctx.user.id, transcript);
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

      const taskData = await orchestrator.generateTask(
        ctx.user.id,
        completedCount,
        profile?.readinessLevel || "not_ready"
      );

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
        assignedBy: "David Park",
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

        // Trigger AI review via orchestrator (fires ReviewCompleted event → policy_agent + manager_agent)
        const criteria = Array.isArray(task.acceptanceCriteria)
          ? task.acceptanceCriteria as string[]
          : [];

        // Count previous revisions for this task
        const previousSubmissions = await db.getTaskSubmissions(input.taskId);
        const revisionCount = previousSubmissions.filter(s => s.status === "revision_needed").length;

        const review = await orchestrator.reviewSubmission(
          ctx.user.id,
          input.taskId,
          submission?.id || 0,
          task.title,
          task.description,
          criteria,
          fileSnapshots,
          revisionCount
        );

        if (submission) {
          // Create evaluation record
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

          // Note: task/submission status updates are now handled by the orchestrator
          // via ACCEPT_SUBMISSION / REQUEST_REVISION actions from the policy engine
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

        // Get AI agent response (via orchestrator — fires StudentQuestion event)
        const agentResponse = await orchestrator.getAgentChatResponse(
          input.channel,
          historyForAgent,
          input.content,
          ctx.user.id
        );

        const agentNames: Record<string, { name: string; role: string }> = {
          manager: { name: "David Park", role: "Project Manager" },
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

  // ─── File Operations (Download/Upload) ───
  fileOps: router({
    download: protectedProcedure
      .input(z.object({ fileId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const file = await db.getFile(input.fileId);
        if (!file) throw new TRPCError({ code: "NOT_FOUND", message: "File not found" });
        // Upload file content to S3 and return a download URL
        const ext = file.name.split(".").pop() || "txt";
        const mimeMap: Record<string, string> = {
          csv: "text/csv", py: "text/x-python", js: "text/javascript", ts: "text/typescript",
          md: "text/markdown", txt: "text/plain", json: "application/json", html: "text/html",
        };
        const mime = mimeMap[ext] || "text/plain";
        const key = `downloads/${ctx.user.id}/${Date.now()}-${file.name}`;
        const { url } = await storagePut(key, file.content || "", mime);
        return { url, fileName: file.name, mimeType: mime };
      }),

    upload: protectedProcedure
      .input(z.object({
        fileName: z.string(),
        contentBase64: z.string(),
        parentPath: z.string().default("/workspace"),
        taskId: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const content = Buffer.from(input.contentBase64, "base64").toString("utf-8");
        const filePath = `${input.parentPath}/${input.fileName}`;
        // Check if file already exists
        const existing = await db.getFileByPath(ctx.user.id, filePath);
        if (existing) {
          await db.updateFile(existing.id, { content });
          return { ...existing, content, updated: true };
        }
        // Create new file
        const newFile = await db.createFile({
          userId: ctx.user.id,
          path: filePath,
          name: input.fileName,
          isDirectory: false,
          content,
          parentPath: input.parentPath,
        });
        return { ...newFile, updated: false };
      }),

    downloadAll: protectedProcedure
      .input(z.object({ taskId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const task = await db.getTask(input.taskId);
        if (!task) throw new TRPCError({ code: "NOT_FOUND" });
        const linkedPaths = parseJsonField(task.linkedFiles);
        const files = linkedPaths.length > 0
          ? await db.getFilesByPaths(ctx.user.id, linkedPaths)
          : [];
        return files.filter(f => !f.isDirectory).map(f => ({
          name: f.name,
          path: f.path,
          content: f.content || "",
        }));
      }),
  }),

  // ─── Code Execution (Simulated Compiler) ───
  compiler: router({
    run: protectedProcedure
      .input(z.object({
        code: z.string(),
        language: z.enum(["python", "javascript"]),
        fileName: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const langLabel = input.language === "python" ? "Python 3.11" : "Node.js 22";
        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: `You are a ${langLabel} code execution simulator. You receive code and must simulate running it, producing realistic terminal output. Rules:\n1. Analyze the code carefully for syntax errors, runtime errors, and logic bugs\n2. If the code has errors, show the exact error message with traceback/stack trace that ${langLabel} would produce\n3. If the code runs successfully, show the exact stdout output\n4. For code that reads files or external data, simulate reasonable test data\n5. Be precise with error line numbers and messages\n6. Return ONLY the terminal output, nothing else - no explanations\n7. Format exactly as a real terminal would show it`,
            },
            {
              role: "user",
              content: `Simulate running this ${input.language} code (file: ${input.fileName || "script"}):\n\n\`\`\`${input.language}\n${input.code}\n\`\`\``,
            },
          ],
        });

        const output = typeof response.choices[0]?.message?.content === "string"
          ? response.choices[0].message.content
          : "[No output]";

        // Detect if there are errors in the output
        const hasError = /error|exception|traceback|syntaxerror|typeerror|nameerror|valueerror|indexerror|keyerror|attributeerror|importerror|referenceerror/i.test(output);

        return {
          output,
          exitCode: hasError ? 1 : 0,
          language: langLabel,
          timestamp: Date.now(),
        };
      }),
  }),

  // ─── Scoring Report (PDF Generation) ───
  report: router({
    generate: protectedProcedure.mutation(async ({ ctx }) => {
      const profile = await db.getOrCreateProfile(ctx.user.id);
      const allTasks = await db.getUserTasks(ctx.user.id);
      const evals = await db.getUserEvaluations(ctx.user.id);
      const decisionLog = agents.getDecisionLog();
      const userName = ctx.user.name || "Student";

      // Calculate aggregate scores
      const completedTasks = allTasks.filter(t => t.status === "completed");
      const avgScores = evals.length > 0 ? {
        correctness: +(evals.reduce((s, e) => s + e.correctness, 0) / evals.length).toFixed(2),
        structure: +(evals.reduce((s, e) => s + e.structure, 0) / evals.length).toFixed(2),
        reasoning: +(evals.reduce((s, e) => s + e.reasoning, 0) / evals.length).toFixed(2),
        completeness: +(evals.reduce((s, e) => s + e.completeness, 0) / evals.length).toFixed(2),
        professionalism: +(evals.reduce((s, e) => s + e.professionalism, 0) / evals.length).toFixed(2),
        overall: +(evals.reduce((s, e) => s + e.overallScore, 0) / evals.length).toFixed(2),
      } : null;

      // Generate AI summary report
      const reportResponse = await invokeLLM({
        messages: [
          {
            role: "system",
            content: `You are a professional workplace performance evaluator. Generate a detailed scoring report for a student who completed a virtual work environment simulation. The report should be professional, constructive, and actionable. Include:\n1. Executive Summary (2-3 sentences)\n2. Strengths (bullet points)\n3. Areas for Improvement (bullet points)\n4. Detailed Performance Analysis per dimension\n5. Recommendations for professional development\n6. Overall readiness assessment\n\nUse professional language suitable for a career development report.`,
          },
          {
            role: "user",
            content: `Generate a performance report for:\n\nStudent: ${userName}\nReadiness Level: ${profile?.readinessLevel || "not_ready"}\nTasks Completed: ${completedTasks.length} / ${allTasks.length}\n\nAverage Scores (out of 4):\n${avgScores ? `- Correctness: ${avgScores.correctness}\n- Structure: ${avgScores.structure}\n- Reasoning: ${avgScores.reasoning}\n- Completeness: ${avgScores.completeness}\n- Professionalism: ${avgScores.professionalism}\n- Overall: ${avgScores.overall}` : "No evaluations yet."}\n\nTask Details:\n${allTasks.map(t => `- ${t.title} (${t.status}, Priority: ${t.priority})`).join("\n")}\n\nEvaluation Details:\n${evals.map(e => `- Task #${e.taskId}: Correctness=${e.correctness}, Structure=${e.structure}, Reasoning=${e.reasoning}, Completeness=${e.completeness}, Professionalism=${e.professionalism}, Overall=${e.overallScore}\n  Feedback: ${e.feedback}`).join("\n")}\n\nAgent Decision Log (last 20):\n${decisionLog.slice(-20).map((d: any) => `- [${d.agentId}] ${d.action}: ${d.reasoning}`).join("\n")}`,
          },
        ],
      });

      const reportContent = typeof reportResponse.choices[0]?.message?.content === "string"
        ? reportResponse.choices[0].message.content
        : "Report generation failed.";

      return {
        studentName: userName,
        readinessLevel: profile?.readinessLevel || "not_ready",
        totalTasks: allTasks.length,
        completedTasks: completedTasks.length,
        averageScores: avgScores,
        evaluations: evals.map(e => ({
          taskId: e.taskId,
          correctness: e.correctness,
          structure: e.structure,
          reasoning: e.reasoning,
          completeness: e.completeness,
          professionalism: e.professionalism,
          overallScore: e.overallScore,
          feedback: e.feedback,
        })),
        aiReport: reportContent,
        generatedAt: Date.now(),
        decisionLogCount: decisionLog.length,
      };
    }),
  }),

  // ─── Agent System (now backed by orchestrator DB) ───
  agentSystem: router({
    profiles: protectedProcedure.query(() => {
      // Return static profiles matching orchestrator agent names
      return [
        {
          id: "hr_agent", name: "Sarah Chen", role: "Senior HR Manager. Conducts interviews, evaluates candidates, and makes hiring decisions.",
          personality: "Professional, warm but evaluative. Structured thinker.",
          goals: ["Evaluate candidate fit", "Assess communication skills", "Determine readiness level"],
          capabilities: [{ name: "Interview", description: "Conduct structured interviews" }, { name: "Evaluate", description: "Score candidates" }],
          canDelegateTo: [], canEscalateTo: ["manager_agent"],
        },
        {
          id: "reviewer_agent", name: "Dr. Alex Rivera", role: "Senior Technical Consultant. Reviews submissions, provides technical mentorship.",
          personality: "Technically brilliant, methodical, patient teacher.",
          goals: ["Ensure code quality", "Provide constructive feedback", "Maintain standards"],
          capabilities: [{ name: "Code Review", description: "Review code submissions" }, { name: "Score", description: "Score against rubric" }],
          canDelegateTo: [], canEscalateTo: ["manager_agent"],
        },
        {
          id: "manager_agent", name: "David Park", role: "Project Manager. Oversees the DataFlow Analytics project, assigns tasks, monitors progress.",
          personality: "Strategic, decisive, supportive but holds people accountable.",
          goals: ["Deliver project on time", "Develop team skills", "Manage client expectations"],
          capabilities: [{ name: "Task Assignment", description: "Create and assign tasks" }, { name: "Escalation Handling", description: "Handle escalated issues" }],
          canDelegateTo: ["reviewer_agent"], canEscalateTo: [],
        },
        {
          id: "policy_agent", name: "Policy Engine", role: "Deterministic Rule Engine. Enforces acceptance, rejection, and escalation rules without LLM.",
          personality: "Deterministic, rule-based, consistent.",
          goals: ["Enforce quality thresholds", "Trigger escalations", "Maintain fairness"],
          capabilities: [{ name: "Rule Evaluation", description: "Apply deterministic business rules" }, { name: "Threshold Check", description: "Check score thresholds" }],
          canDelegateTo: [], canEscalateTo: ["manager_agent"],
        },
        {
          id: "client_agent", name: "James Morrison", role: "VP of Product, DataFlow Inc. External client for the analytics platform project.",
          personality: "Business-focused, somewhat impatient but reasonable.",
          goals: ["Get project delivered", "Clear communication", "Quality deliverables"],
          capabilities: [{ name: "Feedback", description: "Provide client feedback" }, { name: "Requirements", description: "Clarify requirements" }],
          canDelegateTo: [], canEscalateTo: ["manager_agent"],
        },
      ];
    }),

    sharedState: protectedProcedure.query(async ({ ctx }) => {
      // Build shared state from real DB data
      const profile = await db.getOrCreateProfile(ctx.user.id);
      const allTasks = await db.getUserTasks(ctx.user.id);
      const recentEvals = await db.getUserEvaluations(ctx.user.id);
      const recentActions = await db.getRecentAgentActions(ctx.user.id, 20);
      const interview = await db.getInterview(ctx.user.id);

      return {
        candidateProfile: {
          name: ctx.user.name || "Unknown",
          interviewScores: interview?.scores ? (typeof interview.scores === 'string' ? JSON.parse(interview.scores) : interview.scores) : null,
          interviewFeedback: interview?.feedback || null,
          hired: profile?.interviewCompleted ?? false,
          readinessLevel: profile?.readinessLevel || "onboarding",
          completedTaskCount: allTasks.filter(t => t.status === "completed").length,
          performanceHistory: recentEvals.slice(0, 10).map(e => ({
            taskId: String(e.taskId),
            score: e.overallScore,
            timestamp: new Date(e.createdAt).getTime(),
          })),
        },
        project: {
          name: "DataFlow Analytics Platform",
          status: allTasks.length > 0 ? "in_progress" : "planning",
          activeTasks: allTasks.filter(t => t.status !== "completed").map(t => ({
            id: String(t.id),
            title: t.title,
            assignedBy: "manager_agent" as const,
            reviewedBy: t.status === "completed" || t.status === "revision_needed" ? "reviewer_agent" as const : null,
            status: t.status as any,
            priority: t.priority || "medium",
            scores: null,
          })),
          clientSatisfaction: Math.min(100, Math.max(0, 50 + (recentEvals.length > 0 ? Math.round(recentEvals.reduce((s, e) => s + e.overallScore, 0) / recentEvals.length * 12.5) : 0))),
          riskFlags: [
            ...allTasks.filter(t => t.deadlineAt && new Date(t.deadlineAt) < new Date() && t.status !== "completed").map(t => `Overdue: ${t.title}`),
            ...recentActions.filter(a => a.actionType === "ESCALATE_TO_MANAGER").slice(0, 2).map(a => `Escalation: ${(a.payload as any)?.reason || "quality issue"}`),
          ],
        },
        agentDecisionLog: recentActions.map(a => ({
          agentId: a.agentName,
          action: a.actionType,
          reasoning: a.reasoningSummary || "",
          timestamp: new Date(a.createdAt).getTime(),
          triggeredBy: `Event #${a.eventId}`,
        })),
      };
    }),

    decisionLog: protectedProcedure.query(async ({ ctx }) => {
      // Return orchestrator actions as decision log entries
      const actions = await db.getRecentAgentActions(ctx.user.id, 200);
      return actions.map(a => ({
        agentId: a.agentName,
        action: `${a.actionType}${a.deterministic ? " [DETERMINISTIC]" : " [LLM]"}`,
        reasoning: a.reasoningSummary || "No reasoning provided",
        timestamp: new Date(a.createdAt).getTime(),
        triggeredBy: `Event #${a.eventId}`,
        deterministic: a.deterministic,
        status: a.status,
        actionType: a.actionType,
        payload: a.payload,
      }));
    }),

    interAgentMessages: protectedProcedure
      .input(z.object({
        agentId: z.enum(["hr_agent", "manager_agent", "reviewer_agent", "senior_consultant_agent", "client_agent", "policy_agent"]).optional(),
        limit: z.number().min(1).max(100).default(50),
      }).optional())
      .query(async ({ ctx, input }) => {
        // Build inter-agent messages from orchestrator events and actions
        const events = await db.getRecentAgentEvents(ctx.user.id, input?.limit ?? 50);
        const actions = await db.getRecentAgentActions(ctx.user.id, input?.limit ? input.limit * 3 : 150);

        // Convert events + actions into inter-agent message format
        const messages: Array<{
          id: string;
          from: string;
          to: string;
          type: string;
          subject: string;
          payload: any;
          timestamp: number;
          requiresResponse: boolean;
        }> = [];

        // Each event becomes a "trigger" message
        for (const evt of events) {
          const eventActions = actions.filter(a => a.eventId === evt.id);
          const agentSet = new Set(eventActions.map(a => a.agentName));
          const agents = Array.from(agentSet);

          // Event dispatch message
          messages.push({
            id: `evt-${evt.id}`,
            from: "orchestrator" as any,
            to: agents[0] || "manager_agent",
            type: "notification",
            subject: `Event: ${evt.eventType}`,
            payload: typeof evt.payload === 'string' ? JSON.parse(evt.payload) : evt.payload,
            timestamp: new Date(evt.createdAt).getTime(),
            requiresResponse: false,
          });

          // Each action becomes a response/delegation/escalation message
          for (const action of eventActions) {
            const msgType = action.actionType === "ESCALATE_TO_MANAGER" ? "escalation"
              : action.actionType === "SEND_MESSAGE" ? "notification"
              : action.actionType === "CREATE_TASK" ? "delegation"
              : "response";

            const toAgent = action.actionType === "ESCALATE_TO_MANAGER" ? "manager_agent"
              : action.actionType === "NOTIFY_CLIENT" ? "client_agent"
              : action.actionType === "SEND_MESSAGE" ? "manager_agent"
              : "orchestrator";

            messages.push({
              id: `act-${action.id}`,
              from: action.agentName,
              to: toAgent,
              type: msgType,
              subject: `${action.actionType}${action.deterministic ? " (Deterministic)" : " (LLM)"}`,
              payload: {
                reasoning: action.reasoningSummary,
                ...(typeof action.payload === 'string' ? JSON.parse(action.payload) : action.payload || {}),
              },
              timestamp: new Date(action.createdAt).getTime(),
              requiresResponse: msgType === "escalation",
            });
          }
        }

        // Filter by agent if requested
        if (input?.agentId) {
          return messages.filter(m => m.from === input.agentId || m.to === input.agentId);
        }

        return messages.sort((a, b) => a.timestamp - b.timestamp);
      }),

    reset: protectedProcedure.mutation(async ({ ctx }) => {
      await db.resetStudentData(ctx.user.id);
      agents.resetAgentSystem();
      return { success: true };
    }),
  }),

  // ─── Orchestrator Audit Trail ───
  orchestratorLog: router({
    events: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(200).default(50) }).optional())
      .query(async ({ ctx, input }) => {
        return orchestrator.getEventLog(ctx.user.id, input?.limit ?? 50);
      }),

    actions: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(200).default(100) }).optional())
      .query(async ({ ctx, input }) => {
        return orchestrator.getActionLog(ctx.user.id, input?.limit ?? 100);
      }),

    eventDetail: protectedProcedure
      .input(z.object({ eventId: z.number() }))
      .query(async ({ input }) => {
        return orchestrator.getEventWithActions(input.eventId);
      }),

    actionsByType: protectedProcedure
      .input(z.object({
        actionType: z.string(),
        limit: z.number().min(1).max(100).default(20),
      }))
      .query(async ({ ctx, input }) => {
        return db.getAgentActionsByType(ctx.user.id, input.actionType, input.limit);
      }),

    // ── Autonomy Data Endpoints ──
    workflows: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserWorkflows(ctx.user.id);
    }),

    activeWorkflow: protectedProcedure.query(async ({ ctx }) => {
      return db.getActiveWorkflow(ctx.user.id);
    }),

    goals: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserGoals(ctx.user.id);
    }),

    activeGoals: protectedProcedure.query(async ({ ctx }) => {
      return db.getActiveGoals(ctx.user.id);
    }),

    rules: protectedProcedure.query(async ({ ctx }) => {
      return db.getActiveRules(ctx.user.id);
    }),

    activeRules: protectedProcedure.query(async ({ ctx }) => {
      return db.getActiveRules(ctx.user.id);
    }),

    overrides: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserPolicyOverrides(ctx.user.id);
    }),

    // Deadline checker - scans for overdue tasks and fires DeadlineMissed events
    checkDeadlines: protectedProcedure.mutation(async ({ ctx }) => {
      const allTasks = await db.getUserTasks(ctx.user.id);
      const now = new Date();
      const overdueTasks = allTasks.filter(t =>
        t.deadlineAt &&
        new Date(t.deadlineAt) < now &&
        t.status !== "completed" &&
        t.status !== "submitted"
      );

      const results = [];
      for (const task of overdueTasks) {
        // Check if we already fired a DeadlineMissed event for this task recently (within 24h)
        const recentEvents = await db.getRecentAgentEvents(ctx.user.id, 100);
        const alreadyFired = recentEvents.some(e =>
          e.eventType === "DeadlineMissed" &&
          (typeof e.payload === 'string' ? JSON.parse(e.payload) : e.payload)?.taskId === task.id &&
          (Date.now() - new Date(e.createdAt).getTime()) < 24 * 60 * 60 * 1000
        );

        if (!alreadyFired) {
          const result = await orchestrator.dispatchEvent({
            eventType: "DeadlineMissed",
            userId: ctx.user.id,
            payload: {
              taskId: task.id,
              taskTitle: task.title,
              deadline: task.deadlineAt,
              daysOverdue: Math.ceil((now.getTime() - new Date(task.deadlineAt!).getTime()) / (1000 * 60 * 60 * 24)),
            },
            sourceAction: "deadlineChecker.scan",
          });
          results.push({ taskId: task.id, taskTitle: task.title, eventId: result.eventId, actionsExecuted: result.executedActions.length });
        }
      }

      return { checkedTasks: allTasks.length, overdueTasks: overdueTasks.length, eventsFired: results };
    }),
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // ACADEMIC VALIDATION LAYER
  // ═══════════════════════════════════════════════════════════════════════════

  assessments: router({
    submit: protectedProcedure.input(z.object({
      type: z.enum(["pre", "post"]),
      technicalConfidence: z.number().min(1).max(7),
      debuggingConfidence: z.number().min(1).max(7),
      architectureConfidence: z.number().min(1).max(7),
      communicationConfidence: z.number().min(1).max(7),
      deadlineConfidence: z.number().min(1).max(7),
      feedbackConfidence: z.number().min(1).max(7),
      teamworkConfidence: z.number().min(1).max(7),
      workplaceReadiness: z.number().min(1).max(7),
      interviewReadiness: z.number().min(1).max(7),
      coopReadiness: z.number().min(1).max(7),
      biggestStrength: z.string().optional(),
      biggestWeakness: z.string().optional(),
      expectations: z.string().optional(),
      // Post-only fields
      simulationRealism: z.number().min(1).max(7).optional(),
      agentHelpfulness: z.number().min(1).max(7).optional(),
      wouldRecommend: z.number().min(1).max(10).optional(),
      mostValuableAspect: z.string().optional(),
      suggestedImprovement: z.string().optional(),
    })).mutation(async ({ ctx, input }) => {
      // Check if already submitted
      const existing = await db.getUserAssessment(ctx.user.id, input.type);
      if (existing) throw new TRPCError({ code: "CONFLICT", message: `You have already completed the ${input.type}-simulation assessment.` });
      const result = await db.createAssessment({ userId: ctx.user.id, ...input });
      return { success: true, id: result?.id };
    }),

    get: protectedProcedure.input(z.object({
      type: z.enum(["pre", "post"]),
    })).query(async ({ ctx, input }) => {
      return db.getUserAssessment(ctx.user.id, input.type);
    }),

    getAll: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserAssessments(ctx.user.id);
    }),

    status: protectedProcedure.query(async ({ ctx }) => {
      const pre = await db.getUserAssessment(ctx.user.id, "pre");
      const post = await db.getUserAssessment(ctx.user.id, "post");
      return { preCompleted: !!pre, postCompleted: !!post };
    }),
  }),

  reflections: router({
    submit: protectedProcedure.input(z.object({
      taskId: z.number().optional(),
      submissionId: z.number().optional(),
      whatHappened: z.string().min(10),
      whatWentWell: z.string().min(10),
      whatWasChallenging: z.string().min(10),
      whatWouldChange: z.string().min(10),
      actionPlan: z.string().min(10),
      selfScoreEffort: z.number().min(1).max(5),
      selfScoreQuality: z.number().min(1).max(5),
      selfScoreLearning: z.number().min(1).max(5),
      timeSpentMinutes: z.number().optional(),
      difficultyRating: z.number().min(1).max(5).optional(),
      helpSeeking: z.enum(["none", "agent_only", "external", "both"]).optional(),
    })).mutation(async ({ ctx, input }) => {
      // Check if reflection already exists for this task
      if (input.taskId) {
        const existing = await db.getReflectionForTask(ctx.user.id, input.taskId);
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "You have already submitted a reflection for this task." });
      }
      const result = await db.createReflection({ userId: ctx.user.id, ...input });
      return { success: true, id: result?.id };
    }),

    getAll: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserReflections(ctx.user.id);
    }),

    getForTask: protectedProcedure.input(z.object({
      taskId: z.number(),
    })).query(async ({ ctx, input }) => {
      return db.getReflectionForTask(ctx.user.id, input.taskId);
    }),
  }),

  analytics: router({
    // Capture a learning snapshot after task completion
    captureSnapshot: protectedProcedure.input(z.object({
      taskId: z.number(),
    })).mutation(async ({ ctx, input }) => {
      const task = (await db.getUserTasks(ctx.user.id)).find(t => t.id === input.taskId);
      if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });

      // Get evaluation for this task
      const evals = await db.getUserEvaluations(ctx.user.id);
      const taskEval = evals.find(e => e.taskId === input.taskId);
      if (!taskEval) throw new TRPCError({ code: "NOT_FOUND", message: "No evaluation found for this task" });

      // Count submissions/revisions for this task
      const taskSubmissions = await db.getTaskSubmissions(input.taskId);
      const revisionCount = Math.max(0, taskSubmissions.length - 1);

      // Get existing snapshots to compute task number and cumulative avg
      const existingSnapshots = await db.getUserLearningSnapshots(ctx.user.id);
      const taskNumber = existingSnapshots.length + 1;

      // Compute cumulative average (x100 for precision)
      const allScores = [...existingSnapshots.map(s => s.overallScore), taskEval.overallScore];
      const cumulativeAvg = Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 100);

      // Score growth delta from previous snapshot
      const prevSnapshot = existingSnapshots.length > 0 ? existingSnapshots[existingSnapshots.length - 1] : null;
      const scoreGrowthDelta = prevSnapshot ? (taskEval.overallScore - prevSnapshot.overallScore) * 100 : 0;

      // Time to completion
      const timeToCompletion = task.completedAt && task.createdAt
        ? Math.round((new Date(task.completedAt).getTime() - new Date(task.createdAt).getTime()) / (1000 * 60))
        : null;

      // Deadline met?
      const deadlineMet = task.deadlineAt ? new Date(task.completedAt || new Date()) <= new Date(task.deadlineAt) : true;

      // Agent interactions for this task period
      const msgs = await db.getRecentMessages(ctx.user.id, 1000);
      const agentInteractionCount = msgs.filter(m => m.isFromUser).length;

      // Escalation count from agent events
      const events = await db.getRecentAgentEvents(ctx.user.id, 100);
      const escalationCount = events.filter(e => e.eventType === "EscalationTriggered").length;

      // Get current readiness level
      const profile = await db.getOrCreateProfile(ctx.user.id);
      const readinessLevel = profile?.readinessLevel || "not_ready";

      const snapshot = await db.createLearningSnapshot({
        userId: ctx.user.id,
        taskNumber,
        taskId: input.taskId,
        overallScore: taskEval.overallScore,
        correctnessScore: taskEval.correctness,
        structureScore: taskEval.structure,
        reasoningScore: taskEval.reasoning,
        completenessScore: taskEval.completeness,
        professionalismScore: taskEval.professionalism,
        revisionCount,
        timeToCompletionMinutes: timeToCompletion,
        deadlineMet,
        agentInteractionCount,
        escalationCount,
        helpRequestCount: agentInteractionCount, // proxy
        readinessLevel,
        cumulativeAvgScore: cumulativeAvg,
        scoreGrowthDelta,
      });

      return { success: true, id: snapshot?.id, taskNumber };
    }),

    // Get full learning analytics for the current user
    getDashboard: protectedProcedure.query(async ({ ctx }) => {
      return db.computeLearningAnalytics(ctx.user.id);
    }),

    // Get raw snapshots
    getSnapshots: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserLearningSnapshots(ctx.user.id);
    }),
  }),
});

export type AppRouter = typeof appRouter;
