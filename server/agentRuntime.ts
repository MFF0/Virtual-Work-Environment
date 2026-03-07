/**
 * Agent Runtime — Event-driven orchestrator for the VWE multi-agent system.
 *
 * Architecture:
 *   Event → AgentRuntime.emit() → DB persist → route to handler agents →
 *   agents return structured Action[] → execute each action → persist results →
 *   actions may emit new events (escalation, follow-up) → recursive processing
 *
 * Guarantees:
 *   - Idempotency via unique keys on events and actions
 *   - Retry with exponential backoff (max 3 attempts)
 *   - Agent-to-agent communication via shared event bus
 *   - Deterministic rubric rules enforced post-LLM (override if needed)
 */

import { eq, and, asc } from "drizzle-orm";
import { getDb } from "./db";
import {
  agentEvents, InsertAgentEvent,
  agentActions, InsertAgentAction,
  tasks, workspaceFiles, submissions, evaluations, messages, studentProfiles,
} from "../drizzle/schema";
import * as db from "./db";

// ─── Types ───

export type EventType =
  | "InterviewCompleted"
  | "SubmissionCreated"
  | "DeadlineMissed"
  | "MessageReceived"
  | "EscalationReceived"
  | "TaskCompleted"
  | "RevisionRequested";

export type ActionType =
  | "CREATE_TASK"
  | "ACCEPT_SUBMISSION"
  | "REQUEST_REVISION"
  | "ESCALATE_TO_MANAGER"
  | "SEND_MESSAGE"
  | "UPDATE_READINESS_LEVEL"
  | "TRIGGER_REINTERVIEW"
  | "CREATE_FILE"
  | "UPDATE_FILE"
  | "ASSIGN_ONBOARDING"
  | "UPDATE_TASK_STATUS";

export interface AgentAction {
  actionType: ActionType;
  payload: Record<string, unknown>;
  reasoning: string;
}

export interface AgentDecision {
  agentName: string;
  actions: AgentAction[];
}

// ─── Event → Agent Routing Table ───

const EVENT_ROUTING: Record<EventType, string[]> = {
  InterviewCompleted:  ["hr_agent", "manager_agent"],
  SubmissionCreated:   ["reviewer_agent"],
  DeadlineMissed:      ["policy_agent"],
  MessageReceived:     ["client_agent"], // routed dynamically based on channel
  EscalationReceived:  ["manager_agent"],
  TaskCompleted:       ["manager_agent"],
  RevisionRequested:   ["manager_agent"],
};

// ─── Agent Runtime ───

export class AgentRuntime {
  private agentHandlers: Map<string, (event: any, userId: number) => Promise<AgentDecision>>;

  constructor() {
    this.agentHandlers = new Map();
  }

  /** Register an agent handler */
  registerAgent(name: string, handler: (event: any, userId: number) => Promise<AgentDecision>) {
    this.agentHandlers.set(name, handler);
  }

  /** Emit an event into the system — persists, routes, and executes */
  async emit(
    userId: number,
    eventType: EventType,
    payload: Record<string, unknown>,
    sourceAgent?: string,
    idempotencyKey?: string
  ): Promise<{ eventId: number; actions: Array<{ agentName: string; actionType: string; status: string; result?: any }> }> {
    const dbConn = await getDb();
    if (!dbConn) throw new Error("Database not available");

    // Generate idempotency key if not provided
    const idemKey = idempotencyKey || `${eventType}:${userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

    // Check for duplicate event
    const existing = await dbConn.select().from(agentEvents)
      .where(eq(agentEvents.idempotencyKey, idemKey)).limit(1);
    if (existing.length > 0) {
      // Return existing event's actions
      const existingActions = await dbConn.select().from(agentActions)
        .where(eq(agentActions.eventId, existing[0].id)).orderBy(asc(agentActions.createdAt));
      return {
        eventId: existing[0].id,
        actions: existingActions.map(a => ({
          agentName: a.agentName,
          actionType: a.actionType,
          status: a.status,
          result: a.result,
        })),
      };
    }

    // Persist event
    const eventResult = await dbConn.insert(agentEvents).values({
      userId,
      eventType,
      payload: JSON.stringify(payload) as any,
      sourceAgent: sourceAgent || null,
      idempotencyKey: idemKey,
    });
    const eventId = eventResult[0].insertId;

    // Route to agents
    const agentNames = EVENT_ROUTING[eventType] || [];
    const executedActions: Array<{ agentName: string; actionType: string; status: string; result?: any }> = [];

    for (const agentName of agentNames) {
      const handler = this.agentHandlers.get(agentName);
      if (!handler) continue;

      try {
        const decision = await handler({ eventType, payload, eventId }, userId);

        for (const action of decision.actions) {
          const actionIdemKey = `${eventId}:${agentName}:${action.actionType}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

          // Persist action as pending
          const actionResult = await dbConn.insert(agentActions).values({
            userId,
            eventId,
            agentName,
            actionType: action.actionType,
            actionPayload: JSON.stringify(action.payload) as any,
            reasoningSummary: action.reasoning,
            idempotencyKey: actionIdemKey,
          });
          const actionId = actionResult[0].insertId;

          // Execute action
          const result = await this.executeAction(userId, actionId, action);
          executedActions.push({
            agentName,
            actionType: action.actionType,
            status: result.status,
            result: result.data,
          });
        }
      } catch (err) {
        console.error(`[AgentRuntime] Agent ${agentName} failed for event ${eventId}:`, err);
        executedActions.push({
          agentName,
          actionType: "ERROR",
          status: "failed",
          result: { error: String(err) },
        });
      }
    }

    // Mark event as processed
    await dbConn.update(agentEvents)
      .set({ processed: true, processedAt: new Date() })
      .where(eq(agentEvents.id, eventId));

    return { eventId, actions: executedActions };
  }

  /** Execute a single action with retry logic */
  private async executeAction(
    userId: number,
    actionId: number,
    action: AgentAction,
    attempt = 0
  ): Promise<{ status: string; data?: any }> {
    const dbConn = await getDb();
    if (!dbConn) return { status: "failed" };

    const MAX_RETRIES = 3;

    try {
      // Mark as executing
      await dbConn.update(agentActions)
        .set({ status: "executing" })
        .where(eq(agentActions.id, actionId));

      const result = await this.runAction(userId, action);

      // Mark as completed
      await dbConn.update(agentActions)
        .set({
          status: "completed",
          result: JSON.stringify(result) as any,
          executedAt: new Date(),
        })
        .where(eq(agentActions.id, actionId));

      return { status: "completed", data: result };
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        // Exponential backoff
        await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 500));
        await dbConn.update(agentActions)
          .set({ retryCount: attempt + 1 })
          .where(eq(agentActions.id, actionId));
        return this.executeAction(userId, actionId, action, attempt + 1);
      }

      // Mark as failed
      await dbConn.update(agentActions)
        .set({
          status: "failed",
          error: String(err),
          retryCount: attempt,
        })
        .where(eq(agentActions.id, actionId));

      return { status: "failed", data: { error: String(err) } };
    }
  }

  /** Execute a specific action type */
  private async runAction(userId: number, action: AgentAction): Promise<any> {
    const p = action.payload;

    switch (action.actionType) {
      case "CREATE_TASK": {
        const task = await db.createTask({
          userId,
          title: String(p.title || "New Task"),
          description: String(p.description || ""),
          priority: (p.priority as any) || "medium",
          deliverables: (p.deliverables as any) || [],
          acceptanceCriteria: (p.acceptanceCriteria as any) || [],
          linkedFiles: (p.linkedFiles as any) || [],
          deadlineAt: p.deadlineDays ? new Date(Date.now() + Number(p.deadlineDays) * 86400000) : undefined,
          assignedBy: String(p.assignedBy || "Sarah Chen"),
          orderIndex: Number(p.orderIndex || 0),
        });
        return { taskId: task?.id, title: p.title };
      }

      case "ACCEPT_SUBMISSION": {
        const taskId = Number(p.taskId);
        const submissionId = Number(p.submissionId);
        await db.updateTask(taskId, { status: "completed", completedAt: new Date() });
        await db.updateSubmission(submissionId, { status: "accepted", reviewedAt: new Date() });
        return { taskId, submissionId, accepted: true };
      }

      case "REQUEST_REVISION": {
        const taskId = Number(p.taskId);
        const submissionId = Number(p.submissionId);
        await db.updateTask(taskId, { status: "revision_needed" });
        await db.updateSubmission(submissionId, { status: "revision_needed", reviewedAt: new Date() });
        // Send revision message to student
        await db.createMessage({
          userId,
          channel: "manager",
          senderName: "Sarah Chen",
          senderRole: "Senior Manager",
          isFromUser: false,
          content: String(p.message || "Your submission needs revision. Please review the feedback and resubmit."),
        });
        return { taskId, submissionId, revisionRequested: true };
      }

      case "ESCALATE_TO_MANAGER": {
        // Emit a new event for the manager agent
        await this.emit(
          userId,
          "EscalationReceived",
          {
            sourceAgent: p.sourceAgent,
            reason: p.reason,
            taskId: p.taskId,
            submissionId: p.submissionId,
            scores: p.scores,
          },
          String(p.sourceAgent || "reviewer_agent")
        );
        return { escalated: true, reason: p.reason };
      }

      case "SEND_MESSAGE": {
        const msg = await db.createMessage({
          userId,
          channel: (p.channel as any) || "manager",
          senderName: String(p.senderName || "System"),
          senderRole: String(p.senderRole || "System"),
          isFromUser: false,
          content: String(p.content || ""),
        });
        return { messageId: msg?.id, channel: p.channel };
      }

      case "UPDATE_READINESS_LEVEL": {
        await db.updateProfile(userId, {
          readinessLevel: p.level as any,
        });
        return { level: p.level };
      }

      case "TRIGGER_REINTERVIEW": {
        await db.updateProfile(userId, {
          interviewCompleted: false,
        });
        await db.createMessage({
          userId,
          channel: "manager",
          senderName: "Sarah Chen",
          senderRole: "Senior Manager",
          isFromUser: false,
          content: String(p.message || "Based on your recent performance, we'd like you to complete another interview assessment. Please visit the Interview section."),
        });
        return { reinterviewTriggered: true };
      }

      case "CREATE_FILE": {
        const file = await db.createFile({
          userId,
          path: String(p.path || ""),
          name: String(p.name || ""),
          isDirectory: Boolean(p.isDirectory),
          content: String(p.content || ""),
          parentPath: String(p.parentPath || "/"),
        });
        return { fileId: file?.id, path: p.path };
      }

      case "UPDATE_FILE": {
        const fileId = Number(p.fileId);
        await db.updateFile(fileId, { content: String(p.content || "") });
        return { fileId, updated: true };
      }

      case "ASSIGN_ONBOARDING": {
        await db.updateProfile(userId, { onboardingCompleted: true });
        return { onboarded: true };
      }

      case "UPDATE_TASK_STATUS": {
        const taskId = Number(p.taskId);
        await db.updateTask(taskId, {
          status: p.status as any,
          completedAt: p.status === "completed" ? new Date() : undefined,
        });
        return { taskId, status: p.status };
      }

      default:
        throw new Error(`Unknown action type: ${action.actionType}`);
    }
  }
}

// ─── Singleton Runtime Instance ───
export const runtime = new AgentRuntime();

// ─── DB helpers for agent events/actions ───

export async function getRecentEvents(userId: number, limit = 50) {
  const dbConn = await getDb();
  if (!dbConn) return [];
  const { desc } = await import("drizzle-orm");
  return dbConn.select().from(agentEvents)
    .where(eq(agentEvents.userId, userId))
    .orderBy(desc(agentEvents.createdAt))
    .limit(limit);
}

export async function getEventActions(eventId: number) {
  const dbConn = await getDb();
  if (!dbConn) return [];
  return dbConn.select().from(agentActions)
    .where(eq(agentActions.eventId, eventId))
    .orderBy(asc(agentActions.createdAt));
}

export async function getRecentActions(userId: number, limit = 50) {
  const dbConn = await getDb();
  if (!dbConn) return [];
  const { desc } = await import("drizzle-orm");
  return dbConn.select().from(agentActions)
    .where(eq(agentActions.userId, userId))
    .orderBy(desc(agentActions.createdAt))
    .limit(limit);
}
