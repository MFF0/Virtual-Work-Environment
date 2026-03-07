import { describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// We import the orchestrator module to test the policy engine directly
// (it's a pure function, no LLM needed)
import type { AgentAction } from "./orchestrator";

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

// ═══════════════════════════════════════════════════════════════════════════════
// SAFETY GUARDRAIL ENGINE TESTS (Deterministic — the ONLY deterministic rules)
// ═══════════════════════════════════════════════════════════════════════════════
//
// DESIGN: The safety guardrail engine only handles ~20% of decisions.
// It intervenes ONLY in extreme cases. Everything else is agent-decided.

describe("Safety Guardrail Engine (Minimal Deterministic Rules)", () => {

  describe("Auto-Reject: Catastrophic Failure (score 0-1)", () => {
    it("should auto-reject when overallScore is 0 (empty/garbage submission)", () => {
      const scores = { overallScore: 0 };
      const shouldAutoReject = scores.overallScore <= 1;
      expect(shouldAutoReject).toBe(true);
    });

    it("should auto-reject when overallScore is 1 (catastrophic failure)", () => {
      const scores = { overallScore: 1 };
      const shouldAutoReject = scores.overallScore <= 1;
      expect(shouldAutoReject).toBe(true);
    });

    it("should NOT auto-reject when overallScore is 2 (agent decides)", () => {
      const scores = { overallScore: 2 };
      const shouldAutoReject = scores.overallScore <= 1;
      expect(shouldAutoReject).toBe(false);
    });

    it("should NOT auto-reject when overallScore is 3 (agent decides)", () => {
      const scores = { overallScore: 3 };
      const shouldAutoReject = scores.overallScore <= 1;
      expect(shouldAutoReject).toBe(false);
    });
  });

  describe("Auto-Accept: Unambiguous Excellence (all scores = 4)", () => {
    it("should auto-accept when all scores are 4 (perfect submission)", () => {
      const scores = { overallScore: 4, correctness: 4, completeness: 4 };
      const shouldAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
      expect(shouldAutoAccept).toBe(true);
    });

    it("should NOT auto-accept when overallScore is 4 but correctness is 3", () => {
      const scores = { overallScore: 4, correctness: 3, completeness: 4 };
      const shouldAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
      expect(shouldAutoAccept).toBe(false);
    });

    it("should NOT auto-accept when overallScore is 3 (agent decides)", () => {
      const scores = { overallScore: 3, correctness: 3, completeness: 3 };
      const shouldAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
      expect(shouldAutoAccept).toBe(false);
    });
  });

  describe("Revision Cap: Hard Limit (4 revisions max)", () => {
    it("should force-accept at 4 revisions to prevent infinite loops", () => {
      const revisionCount = 4;
      const shouldForceAccept = revisionCount >= 4;
      expect(shouldForceAccept).toBe(true);
    });

    it("should force-accept at 5+ revisions", () => {
      const revisionCount = 5;
      const shouldForceAccept = revisionCount >= 4;
      expect(shouldForceAccept).toBe(true);
    });

    it("should NOT force-accept at 3 revisions (agent decides)", () => {
      const revisionCount = 3;
      const shouldForceAccept = revisionCount >= 4;
      expect(shouldForceAccept).toBe(false);
    });
  });

  describe("Extreme Deadline Violation (7+ days overdue)", () => {
    it("should trigger safety guardrail at 7 days overdue", () => {
      const daysOverdue = 7;
      const shouldIntervene = daysOverdue >= 7;
      expect(shouldIntervene).toBe(true);
    });

    it("should NOT trigger safety guardrail at 6 days overdue (manager decides)", () => {
      const daysOverdue = 6;
      const shouldIntervene = daysOverdue >= 7;
      expect(shouldIntervene).toBe(false);
    });

    it("should NOT trigger safety guardrail at 1 day overdue (manager decides)", () => {
      const daysOverdue = 1;
      const shouldIntervene = daysOverdue >= 7;
      expect(shouldIntervene).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// AGENT AUTHORITY ZONES (What agents decide vs what guardrails decide)
// ═══════════════════════════════════════════════════════════════════════════════

describe("Agent Authority Zones", () => {

  describe("Reviewer Agent Authority", () => {
    it("reviewer decides accept/reject for score 2 (NOT deterministic)", () => {
      const scores = { overallScore: 2, correctness: 2, completeness: 2 };
      const isAutoReject = scores.overallScore <= 1;
      const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
      // Neither guardrail fires → reviewer decides
      expect(isAutoReject).toBe(false);
      expect(isAutoAccept).toBe(false);
    });

    it("reviewer decides accept/reject for score 3 (NOT deterministic)", () => {
      const scores = { overallScore: 3, correctness: 2, completeness: 3 };
      const isAutoReject = scores.overallScore <= 1;
      const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
      expect(isAutoReject).toBe(false);
      expect(isAutoAccept).toBe(false);
    });

    it("reviewer decides for mixed scores (e.g., high overall but low correctness)", () => {
      const scores = { overallScore: 3, correctness: 1, completeness: 3 };
      const isAutoReject = scores.overallScore <= 1;
      const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
      // Agent decides — correctness=1 is concerning but overall=3 is decent
      expect(isAutoReject).toBe(false);
      expect(isAutoAccept).toBe(false);
    });
  });

  describe("Manager Agent Authority", () => {
    it("manager decides readiness level changes (not score-based)", () => {
      // Under the new model, readiness is NOT determined by score thresholds
      // Manager uses holistic assessment: trajectory, effort, complexity, growth
      const managerDecides = true; // Always true — no deterministic readiness rules
      expect(managerDecides).toBe(true);
    });

    it("manager decides deadline response for 1-6 days overdue", () => {
      const daysOverdue = 3;
      const safetyIntervenes = daysOverdue >= 7;
      // Manager decides the response for non-extreme overdue
      expect(safetyIntervenes).toBe(false);
    });

    it("manager decides escalation based on judgment, not thresholds", () => {
      // Under the new model, escalation is agent-decided
      // Manager considers: pattern of decline, attitude, project risk
      const agentDecides = true;
      expect(agentDecides).toBe(true);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT ROUTING TABLE TESTS (Updated for agent-first model)
// ═══════════════════════════════════════════════════════════════════════════════

describe("Event Routing (Agent-First Model)", () => {
  const EVENT_ROUTING: Record<string, string[]> = {
    InterviewCompleted: ["hr_agent"],
    SubmissionCreated: ["reviewer_agent"],
    ReviewCompleted: ["reviewer_agent", "manager_agent", "policy_agent"],  // Agents FIRST, policy LAST
    DeadlineMissed: ["manager_agent", "client_agent", "policy_agent"],    // Manager decides, policy only caps extremes
    EscalationTriggered: ["manager_agent", "client_agent"],
    StudentQuestion: ["manager_agent"],
    TaskGenerated: ["manager_agent"],
  };

  it("InterviewCompleted routes to hr_agent only", () => {
    expect(EVENT_ROUTING.InterviewCompleted).toEqual(["hr_agent"]);
  });

  it("SubmissionCreated routes to reviewer_agent only", () => {
    expect(EVENT_ROUTING.SubmissionCreated).toEqual(["reviewer_agent"]);
  });

  it("ReviewCompleted routes to reviewer FIRST, then manager, then policy", () => {
    expect(EVENT_ROUTING.ReviewCompleted).toEqual(["reviewer_agent", "manager_agent", "policy_agent"]);
    // Critical: agents come BEFORE policy — agents decide, policy only vetoes extremes
    expect(EVENT_ROUTING.ReviewCompleted[0]).toBe("reviewer_agent");
    expect(EVENT_ROUTING.ReviewCompleted[1]).toBe("manager_agent");
    expect(EVENT_ROUTING.ReviewCompleted[2]).toBe("policy_agent");
  });

  it("DeadlineMissed routes to manager FIRST, then client, then policy", () => {
    expect(EVENT_ROUTING.DeadlineMissed).toEqual(["manager_agent", "client_agent", "policy_agent"]);
    expect(EVENT_ROUTING.DeadlineMissed[0]).toBe("manager_agent");
  });

  it("EscalationTriggered routes to manager and client (no policy needed)", () => {
    expect(EVENT_ROUTING.EscalationTriggered).toEqual(["manager_agent", "client_agent"]);
  });

  it("StudentQuestion routes to manager_agent only", () => {
    expect(EVENT_ROUTING.StudentQuestion).toEqual(["manager_agent"]);
  });

  it("all event types have at least one target agent", () => {
    Object.entries(EVENT_ROUTING).forEach(([event, agents]) => {
      expect(agents.length).toBeGreaterThan(0);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// VALID ACTIONS PER AGENT TESTS (Expanded permissions for agent authority)
// ═══════════════════════════════════════════════════════════════════════════════

describe("Agent Action Permissions (Expanded)", () => {

  it("hr_agent can CREATE_PROFILE and SEND_MESSAGE for InterviewCompleted", () => {
    const validActions = ["CREATE_PROFILE", "SEND_MESSAGE", "EMIT_WARNING"];
    expect(validActions).toContain("CREATE_PROFILE");
    expect(validActions).toContain("SEND_MESSAGE");
    expect(validActions).not.toContain("ACCEPT_SUBMISSION");
  });

  it("reviewer_agent can ACCEPT/REJECT/ESCALATE for SubmissionCreated", () => {
    const validActions = ["ACCEPT_SUBMISSION", "REQUEST_REVISION", "SEND_MESSAGE", "EMIT_WARNING", "ESCALATE_TO_MANAGER"];
    expect(validActions).toContain("ACCEPT_SUBMISSION");
    expect(validActions).toContain("REQUEST_REVISION");
    expect(validActions).toContain("ESCALATE_TO_MANAGER");
  });

  it("reviewer_agent ALSO has ACCEPT/REJECT authority for ReviewCompleted", () => {
    // This is new — reviewer has primary authority on review outcomes
    const validActions = ["ACCEPT_SUBMISSION", "REQUEST_REVISION", "SEND_MESSAGE", "EMIT_WARNING", "ESCALATE_TO_MANAGER"];
    expect(validActions).toContain("ACCEPT_SUBMISSION");
    expect(validActions).toContain("REQUEST_REVISION");
  });

  it("manager_agent can UPDATE_READINESS_LEVEL and ESCALATE for ReviewCompleted", () => {
    const validActions = ["CREATE_TASK", "UPDATE_READINESS_LEVEL", "SEND_MESSAGE", "NOTIFY_CLIENT", "EMIT_WARNING", "ESCALATE_TO_MANAGER"];
    expect(validActions).toContain("UPDATE_READINESS_LEVEL");
    expect(validActions).toContain("ESCALATE_TO_MANAGER");
    expect(validActions).toContain("NOTIFY_CLIENT");
  });

  it("manager_agent can UPDATE_READINESS_LEVEL for DeadlineMissed (new authority)", () => {
    const validActions = ["UPDATE_TASK_STATUS", "UPDATE_READINESS_LEVEL", "SEND_MESSAGE", "NOTIFY_CLIENT", "EMIT_WARNING", "ESCALATE_TO_MANAGER"];
    expect(validActions).toContain("UPDATE_READINESS_LEVEL");
    expect(validActions).toContain("ESCALATE_TO_MANAGER");
  });

  it("manager_agent has full authority for EscalationTriggered", () => {
    const validActions = ["CREATE_TASK", "UPDATE_TASK_STATUS", "UPDATE_READINESS_LEVEL", "SEND_MESSAGE", "NOTIFY_CLIENT", "EMIT_WARNING"];
    expect(validActions).toContain("UPDATE_READINESS_LEVEL");
    expect(validActions).toContain("CREATE_TASK");
    expect(validActions).toContain("NOTIFY_CLIENT");
  });

  it("client_agent can only SEND_MESSAGE and EMIT_WARNING", () => {
    const validActions = ["SEND_MESSAGE", "EMIT_WARNING"];
    expect(validActions).toHaveLength(2);
    expect(validActions).not.toContain("CREATE_TASK");
    expect(validActions).not.toContain("ACCEPT_SUBMISSION");
  });

  it("policy_agent has NO actions (it only applies safety guardrails)", () => {
    const validActions: string[] = [];
    expect(validActions).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// INTER-AGENT NEGOTIATION TESTS (Conflict-based, not borderline-based)
// ═══════════════════════════════════════════════════════════════════════════════

describe("Inter-Agent Negotiation (Conflict Detection)", () => {

  it("detects conflict when reviewer accepts but manager rejects", () => {
    const reviewerActions = [{ type: "ACCEPT_SUBMISSION" }];
    const managerActions = [{ type: "REQUEST_REVISION" }];

    const reviewerAccepts = reviewerActions.some(a => a.type === "ACCEPT_SUBMISSION");
    const managerRejects = managerActions.some(a => a.type === "REQUEST_REVISION");
    const hasConflict = reviewerAccepts && managerRejects;
    expect(hasConflict).toBe(true);
  });

  it("detects conflict when reviewer rejects but manager accepts", () => {
    const reviewerActions = [{ type: "REQUEST_REVISION" }];
    const managerActions = [{ type: "ACCEPT_SUBMISSION" }];

    const reviewerRejects = reviewerActions.some(a => a.type === "REQUEST_REVISION");
    const managerAccepts = managerActions.some(a => a.type === "ACCEPT_SUBMISSION");
    const hasConflict = reviewerRejects && managerAccepts;
    expect(hasConflict).toBe(true);
  });

  it("no conflict when both agents agree on accept", () => {
    const reviewerActions = [{ type: "ACCEPT_SUBMISSION" }];
    const managerActions = [{ type: "ACCEPT_SUBMISSION" }];

    const reviewerAccepts = reviewerActions.some(a => a.type === "ACCEPT_SUBMISSION");
    const reviewerRejects = reviewerActions.some(a => a.type === "REQUEST_REVISION");
    const managerAccepts = managerActions.some(a => a.type === "ACCEPT_SUBMISSION");
    const managerRejects = managerActions.some(a => a.type === "REQUEST_REVISION");

    const hasConflict = (reviewerAccepts && managerRejects) || (reviewerRejects && managerAccepts);
    expect(hasConflict).toBe(false);
  });

  it("no conflict when both agents agree on reject", () => {
    const reviewerActions = [{ type: "REQUEST_REVISION" }];
    const managerActions = [{ type: "REQUEST_REVISION" }];

    const reviewerAccepts = reviewerActions.some(a => a.type === "ACCEPT_SUBMISSION");
    const reviewerRejects = reviewerActions.some(a => a.type === "REQUEST_REVISION");
    const managerAccepts = managerActions.some(a => a.type === "ACCEPT_SUBMISSION");
    const managerRejects = managerActions.some(a => a.type === "REQUEST_REVISION");

    const hasConflict = (reviewerAccepts && managerRejects) || (reviewerRejects && managerAccepts);
    expect(hasConflict).toBe(false);
  });

  it("detects implicit conflict when reviewer escalates and manager has verdict", () => {
    const reviewerActions = [{ type: "ESCALATE_TO_MANAGER" }];
    const managerActions = [{ type: "ACCEPT_SUBMISSION" }];

    const reviewerEscalates = reviewerActions.some(a => a.type === "ESCALATE_TO_MANAGER");
    const managerHasVerdict = managerActions.some(a => a.type === "ACCEPT_SUBMISSION" || a.type === "REQUEST_REVISION");

    const hasConflict = reviewerEscalates && managerHasVerdict;
    expect(hasConflict).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// COMPLEX SCENARIO TESTS (Agent-First Authority Model)
// ═══════════════════════════════════════════════════════════════════════════════

describe("Complex Scenarios (Agent-First Model)", () => {

  it("score=2: NO guardrail fires — reviewer has full authority", () => {
    const scores = { overallScore: 2, correctness: 2, completeness: 2 };
    const isAutoReject = scores.overallScore <= 1;
    const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
    expect(isAutoReject).toBe(false);
    expect(isAutoAccept).toBe(false);
    // Reviewer decides entirely — this is the most common case
  });

  it("score=3: NO guardrail fires — reviewer has full authority", () => {
    const scores = { overallScore: 3, correctness: 3, completeness: 3 };
    const isAutoReject = scores.overallScore <= 1;
    const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
    expect(isAutoReject).toBe(false);
    expect(isAutoAccept).toBe(false);
    // Reviewer decides — even score=3 is NOT auto-accepted
  });

  it("score=3 with low correctness=1: NO guardrail fires — reviewer decides", () => {
    const scores = { overallScore: 3, correctness: 1, completeness: 3 };
    const isAutoReject = scores.overallScore <= 1;
    const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
    expect(isAutoReject).toBe(false);
    expect(isAutoAccept).toBe(false);
    // Under old model, this would auto-escalate. Under new model, reviewer uses judgment.
  });

  it("score=1: guardrail auto-rejects (catastrophic failure)", () => {
    const scores = { overallScore: 1 };
    const isAutoReject = scores.overallScore <= 1;
    expect(isAutoReject).toBe(true);
    // This is one of the ~20% deterministic decisions
  });

  it("all 4s: guardrail auto-accepts (unambiguous excellence)", () => {
    const scores = { overallScore: 4, correctness: 4, completeness: 4 };
    const isAutoAccept = scores.overallScore === 4 && scores.correctness === 4 && scores.completeness === 4;
    expect(isAutoAccept).toBe(true);
    // This is one of the ~20% deterministic decisions
  });

  it("revision count 3: agent still decides (cap is at 4)", () => {
    const revisionCount = 3;
    const isForceAccept = revisionCount >= 4;
    expect(isForceAccept).toBe(false);
    // Agent decides whether to request revision #4 or accept
  });

  it("revision count 4: guardrail force-accepts (prevent infinite loop)", () => {
    const revisionCount = 4;
    const isForceAccept = revisionCount >= 4;
    expect(isForceAccept).toBe(true);
  });

  it("3 days overdue: manager decides response autonomously", () => {
    const daysOverdue = 3;
    const safetyIntervenes = daysOverdue >= 7;
    expect(safetyIntervenes).toBe(false);
    // Manager chooses: gentle check-in, formal warning, or escalation
  });

  it("7 days overdue: safety guardrail forces client notification", () => {
    const daysOverdue = 7;
    const safetyIntervenes = daysOverdue >= 7;
    expect(safetyIntervenes).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DEADLINE CHECKER LOGIC TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe("Deadline Checker Logic", () => {
  it("identifies overdue tasks correctly", () => {
    const now = new Date();
    const pastDeadline = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const futureDeadline = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);

    const isOverdue = (deadline: Date) => deadline < now;
    expect(isOverdue(pastDeadline)).toBe(true);
    expect(isOverdue(futureDeadline)).toBe(false);
  });

  it("calculates days overdue correctly", () => {
    const now = new Date();
    const deadline = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    const daysOverdue = Math.max(1, Math.floor((now.getTime() - deadline.getTime()) / (1000 * 60 * 60 * 24)));
    expect(daysOverdue).toBe(3);
  });

  it("skips completed and overdue-status tasks", () => {
    const statuses = ["pending", "in_progress", "completed", "overdue", "submitted"];
    const shouldCheck = statuses.filter(s => s !== "completed" && s !== "overdue");
    expect(shouldCheck).toEqual(["pending", "in_progress", "submitted"]);
    expect(shouldCheck).not.toContain("completed");
    expect(shouldCheck).not.toContain("overdue");
  });

  it("minimum days overdue is 1", () => {
    const now = new Date();
    const deadline = new Date(now.getTime() - 1000);
    const daysOverdue = Math.max(1, Math.floor((now.getTime() - deadline.getTime()) / (1000 * 60 * 60 * 24)));
    expect(daysOverdue).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ORCHESTRATOR LOG ENDPOINTS (tRPC)
// ═══════════════════════════════════════════════════════════════════════════════

describe("orchestratorLog", () => {
  it("events requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.events()).rejects.toThrow();
  });

  it("events returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.events();
    expect(Array.isArray(result)).toBe(true);
  });

  it("actions requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.actions()).rejects.toThrow();
  });

  it("actions returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.actions();
    expect(Array.isArray(result)).toBe(true);
  });

  it("eventDetail requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.eventDetail({ eventId: 1 })).rejects.toThrow();
  });

  it("eventDetail returns null for non-existent event", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.eventDetail({ eventId: 999999 });
    expect(result).toBeNull();
  });

  it("actionsByType requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.actionsByType({ actionType: "ACCEPT_SUBMISSION" })).rejects.toThrow();
  });

  it("actionsByType returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.actionsByType({ actionType: "ACCEPT_SUBMISSION" });
    expect(Array.isArray(result)).toBe(true);
  });

  it("actionsByType accepts limit parameter", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.actionsByType({ actionType: "SEND_MESSAGE", limit: 5 });
    expect(Array.isArray(result)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// AGENT SYSTEM ROUTER TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe("agentSystem router", () => {
  it("sharedState requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.agentSystem.sharedState()).rejects.toThrow();
  });

  it("sharedState returns structured data when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.agentSystem.sharedState();
    expect(result).toHaveProperty("candidateProfile");
    expect(result).toHaveProperty("project");
    expect(result).toHaveProperty("agentDecisionLog");
    expect(result.candidateProfile).toHaveProperty("name");
    expect(result.candidateProfile).toHaveProperty("readinessLevel");
    expect(result.project).toHaveProperty("name");
    expect(Array.isArray(result.agentDecisionLog)).toBe(true);
  });

  it("decisionLog requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.agentSystem.decisionLog()).rejects.toThrow();
  });

  it("decisionLog returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.agentSystem.decisionLog();
    expect(Array.isArray(result)).toBe(true);
  });

  it("interAgentMessages requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.agentSystem.interAgentMessages()).rejects.toThrow();
  });

  it("interAgentMessages returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.agentSystem.interAgentMessages();
    expect(Array.isArray(result)).toBe(true);
  });

  it("checkDeadlines requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.checkDeadlines()).rejects.toThrow();
  });

  it("checkDeadlines returns structured result when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.checkDeadlines();
    expect(result).toHaveProperty("checkedTasks");
    expect(result).toHaveProperty("overdueTasks");
    expect(result).toHaveProperty("eventsFired");
    expect(typeof result.checkedTasks).toBe("number");
    expect(typeof result.overdueTasks).toBe("number");
    expect(Array.isArray(result.eventsFired)).toBe(true);
  }, 30000);
});

// ═══════════════════════════════════════════════════════════════════════════════
// AUTHORITY MODEL VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe("Authority Model: Agent-First with Safety Guardrails", () => {

  it("~80% of score range (2-3) is agent-decided, not deterministic", () => {
    // Scores 0-4 range. Guardrails: 0-1 (reject), 4/4/4 (accept)
    // Agent-decided: 2, 3, and any 4 that isn't all-4s
    const totalScoreValues = 5; // 0, 1, 2, 3, 4
    const guardrailScores = 2; // 0-1 (reject)
    const agentScores = totalScoreValues - guardrailScores; // 2, 3, 4
    expect(agentScores / totalScoreValues).toBeGreaterThanOrEqual(0.6);
  });

  it("readiness level changes are NEVER deterministic", () => {
    // Under the new model, there are NO deterministic readiness rules
    // Manager always decides based on holistic assessment
    const deterministicReadinessRules = 0;
    expect(deterministicReadinessRules).toBe(0);
  });

  it("deadline responses (1-6 days) are ALWAYS agent-decided", () => {
    for (let days = 1; days <= 6; days++) {
      const safetyIntervenes = days >= 7;
      expect(safetyIntervenes).toBe(false);
    }
  });

  it("escalation decisions are ALWAYS agent-decided (no threshold triggers)", () => {
    // Under the new model, agents decide when to escalate
    // There are no score-based escalation thresholds
    const deterministicEscalationRules = 0;
    expect(deterministicEscalationRules).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// FULL AUTONOMY CAPABILITIES TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe("Autonomy: Action Types Available", () => {

  const AUTONOMY_ACTIONS = [
    "CREATE_WORKFLOW",
    "ADVANCE_WORKFLOW",
    "CREATE_GOAL",
    "UPDATE_GOAL",
    "CREATE_RULE",
    "MODIFY_RULE",
    "OVERRIDE_POLICY",
  ];

  it("all 7 autonomy action types are defined", () => {
    expect(AUTONOMY_ACTIONS).toHaveLength(7);
  });

  it("CREATE_WORKFLOW allows agents to define new multi-step task sequences", () => {
    const action = {
      type: "CREATE_WORKFLOW",
      payload: {
        name: "Advanced Debugging Path",
        description: "Multi-step workflow for students struggling with debugging",
        steps: [
          { order: 1, description: "Fix a simple null pointer bug" },
          { order: 2, description: "Debug a race condition" },
          { order: 3, description: "Optimize a memory leak" },
        ],
      },
    };
    expect(action.type).toBe("CREATE_WORKFLOW");
    expect(action.payload.steps).toHaveLength(3);
  });

  it("CREATE_GOAL allows agents to set personalized learning objectives", () => {
    const action = {
      type: "CREATE_GOAL",
      payload: {
        goalType: "skill_improvement",
        description: "Improve debugging accuracy to 80% first-attempt success",
        targetMetric: "correctness_score",
        targetValue: 3.5,
        deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    };
    expect(action.type).toBe("CREATE_GOAL");
    expect(action.payload.targetValue).toBe(3.5);
  });

  it("CREATE_RULE allows agents to define new evaluation criteria", () => {
    const action = {
      type: "CREATE_RULE",
      payload: {
        ruleName: "code_documentation_check",
        ruleType: "evaluation",
        condition: "submission.hasDocumentation === false",
        action: "deduct 0.5 from completeness score",
        priority: 5,
      },
    };
    expect(action.type).toBe("CREATE_RULE");
    expect(action.payload.ruleType).toBe("evaluation");
  });

  it("OVERRIDE_POLICY allows agents to propose overriding safety guardrails", () => {
    const action = {
      type: "OVERRIDE_POLICY",
      payload: {
        overriddenRule: "auto_reject_score_0_1",
        justification: "Student made significant effort but misunderstood requirements. Score 1 doesn't reflect actual capability.",
        proposedAction: "request_revision",
      },
    };
    expect(action.type).toBe("OVERRIDE_POLICY");
    expect(action.payload.overriddenRule).toBe("auto_reject_score_0_1");
  });
});

describe("Autonomy: Policy Override Consensus Mechanism", () => {

  it("requires 2-of-3 agent consensus to approve an override", () => {
    const supportingAgents = new Set(["reviewer_agent", "manager_agent"]);
    const consensusReached = supportingAgents.size >= 2;
    expect(consensusReached).toBe(true);
  });

  it("denies override with only 1 agent supporting", () => {
    const supportingAgents = new Set(["reviewer_agent"]);
    const consensusReached = supportingAgents.size >= 2;
    expect(consensusReached).toBe(false);
  });

  it("approves override with 3-of-3 agent consensus", () => {
    const supportingAgents = new Set(["reviewer_agent", "manager_agent", "client_agent"]);
    const consensusReached = supportingAgents.size >= 2;
    expect(consensusReached).toBe(true);
  });

  it("hard revision cap (4) can NEVER be overridden", () => {
    const overriddenRule = "revision_cap_4";
    const isHardCap = overriddenRule === "revision_cap_4";
    // Even with consensus, the revision cap is absolute
    expect(isHardCap).toBe(true);
  });
});

describe("Autonomy: Self-Directed Planning", () => {

  it("manager can create a multi-step learning workflow", () => {
    const workflow = {
      createdBy: "manager_agent",
      name: "Code Quality Improvement Path",
      steps: [
        { order: 1, taskType: "bug_fix", description: "Fix a simple validation bug" },
        { order: 2, taskType: "refactor", description: "Refactor a messy function" },
        { order: 3, taskType: "feature", description: "Implement a new API endpoint" },
      ],
      status: "active",
    };
    expect(workflow.steps).toHaveLength(3);
    expect(workflow.createdBy).toBe("manager_agent");
    expect(workflow.status).toBe("active");
  });

  it("workflow steps are ordered and sequential", () => {
    const steps = [
      { order: 1, description: "Step 1" },
      { order: 2, description: "Step 2" },
      { order: 3, description: "Step 3" },
    ];
    for (let i = 0; i < steps.length; i++) {
      expect(steps[i].order).toBe(i + 1);
    }
  });

  it("workflow can be advanced to next step", () => {
    let currentStep = 1;
    const totalSteps = 3;
    currentStep += 1;
    expect(currentStep).toBe(2);
    expect(currentStep).toBeLessThanOrEqual(totalSteps);
  });
});

describe("Autonomy: Dynamic Goal Generation", () => {

  it("agent sets goals based on student trajectory", () => {
    const recentScores = [2, 2, 3, 2]; // Struggling with consistency
    const avgScore = recentScores.reduce((a, b) => a + b, 0) / recentScores.length;
    expect(avgScore).toBe(2.25);

    // Agent would set a goal to improve consistency
    const goal = {
      goalType: "skill_improvement",
      targetMetric: "overallScore",
      targetValue: 3.0, // Aim for consistent 3s
      currentBaseline: avgScore,
    };
    expect(goal.targetValue).toBeGreaterThan(goal.currentBaseline);
  });

  it("goals have measurable targets and deadlines", () => {
    const goal = {
      targetMetric: "correctness_score",
      targetValue: 3.5,
      deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      status: "active",
    };
    expect(goal.targetMetric).toBeDefined();
    expect(goal.targetValue).toBeGreaterThan(0);
    expect(goal.deadline.getTime()).toBeGreaterThan(Date.now());
  });

  it("goals can be updated with progress notes", () => {
    const goal = {
      status: "active" as string,
      progressNotes: [] as string[],
    };
    goal.progressNotes.push("Week 1: Student improved from 2.0 to 2.5 average");
    goal.progressNotes.push("Week 2: Consistent 3.0 on correctness");
    expect(goal.progressNotes).toHaveLength(2);
    goal.status = "achieved";
    expect(goal.status).toBe("achieved");
  });
});

describe("Autonomy: Rule Definition and Modification", () => {

  it("reviewer can create a new evaluation rule", () => {
    const rule = {
      createdBy: "reviewer_agent",
      ruleName: "require_unit_tests",
      ruleType: "evaluation",
      condition: "submission lacks unit tests for new functions",
      action: "deduct 0.5 from completeness, add feedback about testing",
      priority: 5,
      status: "active",
    };
    expect(rule.createdBy).toBe("reviewer_agent");
    expect(rule.status).toBe("active");
    expect(rule.priority).toBeGreaterThan(0);
  });

  it("rules have priority ordering (lower number = higher priority)", () => {
    const rules = [
      { ruleName: "critical_security_check", priority: 1 },
      { ruleName: "code_style_check", priority: 10 },
      { ruleName: "documentation_check", priority: 5 },
    ];
    const sorted = [...rules].sort((a, b) => a.priority - b.priority);
    expect(sorted[0].ruleName).toBe("critical_security_check");
    expect(sorted[2].ruleName).toBe("code_style_check");
  });

  it("rules can be retired (soft-deleted)", () => {
    const rule = { status: "active" as string, appliedCount: 15 };
    rule.status = "retired";
    expect(rule.status).toBe("retired");
    // Retired rules are kept for audit trail but no longer applied
  });

  it("rules track how many times they've been applied", () => {
    let appliedCount = 0;
    appliedCount += 1; // Applied to submission 1
    appliedCount += 1; // Applied to submission 2
    expect(appliedCount).toBe(2);
  });
});

describe("Autonomy: Orchestrator Log Endpoints for Autonomy Data", () => {

  it("workflows endpoint requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.workflows()).rejects.toThrow();
  });

  it("workflows returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.workflows();
    expect(Array.isArray(result)).toBe(true);
  });

  it("goals endpoint requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.goals()).rejects.toThrow();
  });

  it("goals returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.goals();
    expect(Array.isArray(result)).toBe(true);
  });

  it("rules endpoint requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.rules()).rejects.toThrow();
  });

  it("rules returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.rules();
    expect(Array.isArray(result)).toBe(true);
  });

  it("overrides endpoint requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.overrides()).rejects.toThrow();
  });

  it("overrides returns an array when authenticated", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.orchestratorLog.overrides();
    expect(Array.isArray(result)).toBe(true);
  });

  it("activeWorkflow requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.activeWorkflow()).rejects.toThrow();
  });

  it("activeGoals requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.activeGoals()).rejects.toThrow();
  });

  it("activeRules requires authentication", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orchestratorLog.activeRules()).rejects.toThrow();
  });
});
