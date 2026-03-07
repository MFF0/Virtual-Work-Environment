import { describe, it, expect } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function makeCtx(userId = 1): TrpcContext {
  const user: AuthenticatedUser = {
    id: userId,
    openId: `test-academic-${userId}`,
    email: `test${userId}@example.com`,
    name: "Test Student",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return { user, setCookie: () => {} };
}

function createCaller(ctx: TrpcContext) {
  return appRouter.createCaller(ctx);
}

describe("Academic Validation Layer", () => {
  describe("Assessments", () => {
    const validAssessment = {
      type: "pre" as const,
      technicalConfidence: 4,
      debuggingConfidence: 3,
      architectureConfidence: 2,
      communicationConfidence: 5,
      deadlineConfidence: 4,
      feedbackConfidence: 3,
      teamworkConfidence: 4,
      workplaceReadiness: 3,
      interviewReadiness: 2,
      coopReadiness: 3,
      biggestStrength: "Problem solving",
      biggestWeakness: "Time management",
      expectations: "Learn professional workflows",
    };

    it("should accept a valid pre-assessment submission", async () => {
      const caller = createCaller(makeCtx(9001));
      try {
        const result = await caller.assessments.submit(validAssessment);
        expect(result.success).toBe(true);
      } catch (e: any) {
        // CONFLICT is ok if already submitted
        if (e.code !== "CONFLICT") throw e;
      }
    });

    it("should reject assessment with out-of-range Likert values", async () => {
      const caller = createCaller(makeCtx(9002));
      await expect(
        caller.assessments.submit({ ...validAssessment, technicalConfidence: 8 })
      ).rejects.toThrow();
    });

    it("should reject assessment with Likert value below 1", async () => {
      const caller = createCaller(makeCtx(9003));
      await expect(
        caller.assessments.submit({ ...validAssessment, debuggingConfidence: 0 })
      ).rejects.toThrow();
    });

    it("should check assessment status", async () => {
      const caller = createCaller(makeCtx(9004));
      const status = await caller.assessments.status();
      expect(status).toHaveProperty("preCompleted");
      expect(status).toHaveProperty("postCompleted");
      expect(typeof status.preCompleted).toBe("boolean");
      expect(typeof status.postCompleted).toBe("boolean");
    });

    it("should get all assessments for a user", async () => {
      const caller = createCaller(makeCtx(9005));
      const all = await caller.assessments.getAll();
      expect(Array.isArray(all)).toBe(true);
    });

    it("should accept post-assessment with simulation feedback fields", async () => {
      const caller = createCaller(makeCtx(9006));
      try {
        const result = await caller.assessments.submit({
          ...validAssessment,
          type: "post",
          simulationRealism: 5,
          agentHelpfulness: 6,
          wouldRecommend: 8,
          mostValuableAspect: "Realistic feedback from agents",
          suggestedImprovement: "More task variety",
        });
        expect(result.success).toBe(true);
      } catch (e: any) {
        if (e.code !== "CONFLICT") throw e;
      }
    });

    it("should reject duplicate assessment for same type", async () => {
      const caller = createCaller(makeCtx(9007));
      // Submit first
      try {
        await caller.assessments.submit(validAssessment);
      } catch (e: any) {
        if (e.code !== "CONFLICT") throw e;
      }
      // Submit duplicate should fail
      await expect(
        caller.assessments.submit(validAssessment)
      ).rejects.toThrow();
    });
  });

  describe("Reflections", () => {
    const validReflection = {
      whatHappened: "I worked on a data processing task that required building a pipeline.",
      whatWentWell: "I successfully implemented the core logic and handled edge cases.",
      whatWasChallenging: "Understanding the async patterns was difficult at first.",
      whatWouldChange: "I would start with better planning and pseudocode before coding.",
      actionPlan: "Next time I will write tests first and plan the architecture before implementation.",
      selfScoreEffort: 4,
      selfScoreQuality: 3,
      selfScoreLearning: 5,
      timeSpentMinutes: 45,
      difficultyRating: 3,
      helpSeeking: "agent_only" as const,
    };

    it("should accept a valid reflection submission", async () => {
      const caller = createCaller(makeCtx(9010));
      try {
        const result = await caller.reflections.submit(validReflection);
        expect(result.success).toBe(true);
      } catch (e: any) {
        if (e.code !== "CONFLICT") throw e;
      }
    });

    it("should reject reflection with text too short", async () => {
      const caller = createCaller(makeCtx(9011));
      await expect(
        caller.reflections.submit({ ...validReflection, whatHappened: "short" })
      ).rejects.toThrow();
    });

    it("should reject reflection with self-score out of range", async () => {
      const caller = createCaller(makeCtx(9012));
      await expect(
        caller.reflections.submit({ ...validReflection, selfScoreEffort: 6 })
      ).rejects.toThrow();
    });

    it("should get all reflections for a user", async () => {
      const caller = createCaller(makeCtx(9013));
      const all = await caller.reflections.getAll();
      expect(Array.isArray(all)).toBe(true);
    });

    it("should accept reflection without optional fields", async () => {
      const caller = createCaller(makeCtx(9014));
      try {
        const result = await caller.reflections.submit({
          whatHappened: "Worked on a backend API endpoint for user management.",
          whatWentWell: "Got the CRUD operations working correctly with proper validation.",
          whatWasChallenging: "Error handling was tricky, especially for concurrent requests.",
          whatWouldChange: "Would add more comprehensive error handling from the start.",
          actionPlan: "Will study error handling patterns and implement them proactively.",
          selfScoreEffort: 4,
          selfScoreQuality: 3,
          selfScoreLearning: 4,
        });
        expect(result.success).toBe(true);
      } catch (e: any) {
        if (e.code !== "CONFLICT") throw e;
      }
    });

    it("should validate help-seeking enum values", async () => {
      const caller = createCaller(makeCtx(9015));
      await expect(
        caller.reflections.submit({ ...validReflection, helpSeeking: "invalid" as any })
      ).rejects.toThrow();
    });
  });

  describe("Analytics", () => {
    it("should return analytics dashboard data", async () => {
      const caller = createCaller(makeCtx(9020));
      const dashboard = await caller.analytics.getDashboard();
      expect(dashboard).toHaveProperty("hasData");
      expect(dashboard).toHaveProperty("taskCount");
      expect(dashboard).toHaveProperty("snapshots");
    });

    it("should return empty snapshots for new user", async () => {
      const caller = createCaller(makeCtx(9021));
      const snapshots = await caller.analytics.getSnapshots();
      expect(Array.isArray(snapshots)).toBe(true);
    });

    it("should reject snapshot capture for non-existent task", async () => {
      const caller = createCaller(makeCtx(9022));
      await expect(
        caller.analytics.captureSnapshot({ taskId: 999999 })
      ).rejects.toThrow();
    });
  });

  describe("Input Validation", () => {
    it("should reject assessment with invalid type", async () => {
      const caller = createCaller(makeCtx(9030));
      await expect(
        caller.assessments.submit({
          type: "invalid" as any,
          technicalConfidence: 4, debuggingConfidence: 3, architectureConfidence: 2,
          communicationConfidence: 5, deadlineConfidence: 4, feedbackConfidence: 3,
          teamworkConfidence: 4, workplaceReadiness: 3, interviewReadiness: 2, coopReadiness: 3,
        })
      ).rejects.toThrow();
    });

    it("should reject wouldRecommend above 10", async () => {
      const caller = createCaller(makeCtx(9031));
      await expect(
        caller.assessments.submit({
          type: "post",
          technicalConfidence: 4, debuggingConfidence: 3, architectureConfidence: 2,
          communicationConfidence: 5, deadlineConfidence: 4, feedbackConfidence: 3,
          teamworkConfidence: 4, workplaceReadiness: 3, interviewReadiness: 2, coopReadiness: 3,
          simulationRealism: 5, agentHelpfulness: 6, wouldRecommend: 11,
        })
      ).rejects.toThrow();
    });

    it("should reject difficulty rating above 5", async () => {
      const caller = createCaller(makeCtx(9032));
      await expect(
        caller.reflections.submit({
          whatHappened: "Worked on a complex task involving data analysis.",
          whatWentWell: "Successfully completed the analysis with accurate results.",
          whatWasChallenging: "The dataset was large and required optimization.",
          whatWouldChange: "Would use more efficient algorithms from the start.",
          actionPlan: "Study algorithm optimization techniques for large datasets.",
          selfScoreEffort: 4, selfScoreQuality: 3, selfScoreLearning: 4,
          difficultyRating: 6,
        })
      ).rejects.toThrow();
    });
  });
});
