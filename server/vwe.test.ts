import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { INTERVIEW_QUESTIONS } from "./agents";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(userId = 1): TrpcContext {
  const user: AuthenticatedUser = {
    id: userId,
    openId: `test-user-${userId}`,
    email: `test${userId}@example.com`,
    name: "Test User",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  return {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: vi.fn(),
    } as unknown as TrpcContext["res"],
  };
}

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: vi.fn(),
    } as unknown as TrpcContext["res"],
  };
}

// ─── Interview Questions ───
describe("Interview Questions", () => {
  it("should have exactly 5 questions", () => {
    expect(INTERVIEW_QUESTIONS).toHaveLength(5);
  });

  it("each question should have question text and evaluates field", () => {
    INTERVIEW_QUESTIONS.forEach((q) => {
      expect(q.question).toBeTruthy();
      expect(typeof q.question).toBe("string");
      expect(q.evaluates).toBeTruthy();
      expect(["communication", "reasoning", "professionalism"]).toContain(q.evaluates);
    });
  });
});

// ─── Auth ───
describe("auth.me", () => {
  it("returns user when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeTruthy();
    expect(result?.name).toBe("Test User");
    expect(result?.email).toBe("test1@example.com");
  });

  it("returns null when not authenticated", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeNull();
  });
});

// ─── Profile ───
describe("profile", () => {
  it("get requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.profile.get()).rejects.toThrow();
  });

  it("stats requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.profile.stats()).rejects.toThrow();
  });

  it("update validates input schema", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    // Valid enum value should not throw schema error
    // Invalid readiness level should throw
    await expect(
      caller.profile.update({ readinessLevel: "invalid_level" as any })
    ).rejects.toThrow();
  });
});

// ─── Tasks ───
describe("tasks", () => {
  it("list requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.tasks.list()).rejects.toThrow();
  });

  it("get requires a valid id", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    // Non-existent task should throw NOT_FOUND
    await expect(caller.tasks.get({ id: 999999 })).rejects.toThrow();
  });

  it("updateStatus validates status enum", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.tasks.updateStatus({ id: 1, status: "invalid_status" as any })
    ).rejects.toThrow();
  });
});

// ─── Files ───
describe("files", () => {
  it("list requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.files.list()).rejects.toThrow();
  });

  it("getByPath requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.files.getByPath({ path: "/test" })).rejects.toThrow();
  });

  it("create returns a file object with correct fields", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.files.create({ path: "/test/file.txt", name: "file.txt", isDirectory: false, content: "hello" });
    expect(result).toBeTruthy();
    expect(result?.path).toBe("/test/file.txt");
    expect(result?.name).toBe("file.txt");
    expect(result?.content).toBe("hello");
  });
});

// ─── Messages ───
describe("messages", () => {
  it("getChannel requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.messages.getChannel({ channel: "manager" })).rejects.toThrow();
  });

  it("send validates channel enum", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.messages.send({ channel: "invalid_channel" as any, content: "test" })
    ).rejects.toThrow();
  });

  it("send requires non-empty content", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.messages.send({ channel: "manager", content: "" })
    ).rejects.toThrow();
  });
});

// ─── Submissions ───
describe("submissions", () => {
  it("submit requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.submissions.submit({ taskId: 1 })).rejects.toThrow();
  });

  it("getForTask requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.submissions.getForTask({ taskId: 1 })).rejects.toThrow();
  });

  it("getEvaluation requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.submissions.getEvaluation({ submissionId: 1 })).rejects.toThrow();
  });
});

// ─── Interview ───
describe("interview", () => {
  it("start requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.interview.start()).rejects.toThrow();
  });

  it("getLatest requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.interview.getLatest()).rejects.toThrow();
  });

  it("submitAnswer validates input", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    // Empty answer should fail validation
    await expect(
      caller.interview.submitAnswer({ interviewId: 1, answer: "" })
    ).rejects.toThrow();
  });
});
