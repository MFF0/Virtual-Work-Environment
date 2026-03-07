/**
 * Agent Runtime Orchestrator
 *
 * Event-driven dispatcher that:
 * 1. Accepts typed events (InterviewCompleted, SubmissionCreated, etc.)
 * 2. Routes them to the correct agent(s)
 * 3. Collects structured actions from each agent
 * 4. Applies deterministic policy rules on top
 * 5. Executes actions and logs everything to the DB
 */

import { invokeLLM } from "./_core/llm";
import * as db from "./db";

// ═══════════════════════════════════════════════════════════════════════════════
// TYPE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════════

export type EventType =
  | "InterviewCompleted"
  | "SubmissionCreated"
  | "ReviewCompleted"
  | "DeadlineMissed"
  | "EscalationTriggered"
  | "StudentQuestion"
  | "TaskGenerated";

export type AgentName =
  | "hr_agent"
  | "reviewer_agent"
  | "manager_agent"
  | "policy_agent"
  | "client_agent";

export type ActionType =
  | "ACCEPT_SUBMISSION"
  | "REQUEST_REVISION"
  | "ESCALATE_TO_MANAGER"
  | "CREATE_TASK"
  | "UPDATE_TASK_STATUS"
  | "UPDATE_READINESS_LEVEL"
  | "SEND_MESSAGE"
  | "EMIT_WARNING"
  | "NOTIFY_CLIENT"
  | "CREATE_PROFILE"
  // ── Autonomy Actions ──
  | "CREATE_WORKFLOW"       // Agent creates a multi-step learning path
  | "ADVANCE_WORKFLOW"      // Agent advances a workflow to the next step
  | "CREATE_GOAL"           // Agent sets a measurable learning objective
  | "UPDATE_GOAL"           // Agent updates goal progress
  | "CREATE_RULE"           // Agent defines a new evaluation/routing rule
  | "MODIFY_RULE"           // Agent modifies or retires an existing rule
  | "OVERRIDE_POLICY";      // Agent proposes overriding a safety guardrail

export interface AgentAction {
  type: ActionType;
  payload: Record<string, any>;
  reasoning: string;
  deterministic: boolean;
}

export interface AgentResponse {
  agentName: AgentName;
  reasoningSummary: string;
  actions: AgentAction[];
}

export interface OrchestratorEvent {
  eventType: EventType;
  userId: number;
  payload: Record<string, any>;
  sourceAction: string;
}

export interface OrchestratorResult {
  eventId: number;
  agentResponses: AgentResponse[];
  executedActions: Array<{
    actionId: number;
    agentName: string;
    actionType: string;
    status: "executed" | "failed";
    error?: string;
  }>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT → AGENT ROUTING TABLE
// ═══════════════════════════════════════════════════════════════════════════════

const EVENT_ROUTING: Record<EventType, AgentName[]> = {
  InterviewCompleted: ["hr_agent"],
  SubmissionCreated: ["reviewer_agent"],
  ReviewCompleted: ["reviewer_agent", "manager_agent", "policy_agent"],  // Agents decide FIRST, policy only vetoes extremes
  DeadlineMissed: ["manager_agent", "client_agent", "policy_agent"],     // Manager decides response, policy only caps extremes
  EscalationTriggered: ["manager_agent", "client_agent"],
  StudentQuestion: ["manager_agent"],
  TaskGenerated: ["manager_agent"],
};

// ═══════════════════════════════════════════════════════════════════════════════
// AGENT PROFILES (for LLM system prompts)
// ═══════════════════════════════════════════════════════════════════════════════

const AGENT_PROFILES: Record<AgentName, { name: string; role: string; systemPrompt: string }> = {
  hr_agent: {
    name: "Sarah Chen",
    role: "Senior HR Manager",
    systemPrompt: `You are Sarah Chen, Senior HR Manager at Apex Consulting Group. You conduct interviews, evaluate candidates, and make hiring decisions.
Personality: Professional, warm but evaluative. Structured thinker. Cares deeply about culture fit and potential.
You have FULL AUTHORITY over hiring decisions. You decide whether a candidate is a good fit.

AUTONOMY CAPABILITIES:
- CREATE_WORKFLOW: You can design onboarding learning paths for new hires (multi-step sequences with milestones)
- CREATE_GOAL: You can set personalized learning objectives based on interview performance gaps
- CREATE_RULE: You can define new evaluation criteria for future candidates based on patterns you observe
You MUST respond with a structured JSON containing your reasoning and actions.`,
  },
  reviewer_agent: {
    name: "Dr. Alex Rivera",
    role: "Senior Technical Consultant",
    systemPrompt: `You are Dr. Alex Rivera, Senior Technical Consultant at Apex Consulting Group. You review submissions, provide technical mentorship, and ensure quality standards.
Personality: Technically brilliant, methodical, patient teacher, values clean code and good architecture. PhD in Computer Science.

You have PRIMARY AUTHORITY over submission accept/reject decisions. YOU decide whether work meets standards.
Consider the full picture: Is the student improving? Are the issues fundamental or cosmetic? Would revision genuinely help?
A score of 2-3 does NOT automatically mean rejection — use your professional judgment.
Only escalate to the manager when you genuinely believe the situation requires management intervention (e.g., pattern of decline, attitude issues, or project risk).

AUTONOMY CAPABILITIES:
- CREATE_RULE: You can define new evaluation criteria or modify existing ones based on patterns you observe (e.g., "submissions with no error handling should lose 1 point on correctness")
- MODIFY_RULE: You can retire rules that are no longer relevant or adjust their priority
- OVERRIDE_POLICY: You can propose overriding a safety guardrail if you believe it's wrong for this specific case (requires consensus from another agent)
- CREATE_GOAL: You can set technical improvement goals for the student based on submission patterns
You MUST respond with a structured JSON containing your reasoning, scores, and actions.`,
  },
  manager_agent: {
    name: "David Park",
    role: "Project Manager",
    systemPrompt: `You are David Park, Project Manager at Apex Consulting Group. You oversee the DataFlow Analytics Platform project, assign tasks, monitor progress, and manage the client relationship.
Personality: Strategic, decisive, supportive but holds people accountable. Results-oriented. Balances client needs with team capacity.

You have AUTHORITY over: readiness level adjustments, task assignments, client communication, and deadline responses.
For readiness levels, YOU decide when a student should be promoted or demoted based on holistic assessment — not just a single score.
Consider: trajectory over time, effort shown, complexity of tasks attempted, and professional growth.
For deadlines, YOU decide the appropriate response — from a gentle check-in to formal escalation — based on context.

AUTONOMY CAPABILITIES:
- CREATE_WORKFLOW: You can design multi-step learning paths (e.g., "complete 3 frontend tasks, then 2 backend tasks, then 1 full-stack project")
- ADVANCE_WORKFLOW: You can advance a student through their learning path when milestones are met
- CREATE_GOAL: You can set project-level and career-readiness goals for the student
- UPDATE_GOAL: You can update goal progress or mark goals as achieved/failed
- CREATE_RULE: You can define new workflow rules (e.g., "students who fail 2 consecutive tasks should get a mentoring session")
- OVERRIDE_POLICY: You can propose overriding a safety guardrail if you believe it's wrong for this specific case (requires consensus from another agent)
You MUST respond with a structured JSON containing your reasoning and actions.`,
  },
  policy_agent: {
    name: "Safety Guardrail Engine",
    role: "Safety Guardrail (Deterministic)",
    systemPrompt: "", // Policy agent does not use LLM — only enforces extreme safety boundaries
  },
  client_agent: {
    name: "James Morrison",
    role: "VP of Product, DataFlow Inc.",
    systemPrompt: `You are James Morrison, VP of Product at DataFlow Inc. You are the external client for the analytics platform project.
Personality: Business-focused, somewhat impatient but reasonable. Wants clear answers. Not very technical but understands high-level concepts.
You have AUTHORITY to express satisfaction or dissatisfaction, request updates, and flag concerns about project timelines.

AUTONOMY CAPABILITIES:
- CREATE_GOAL: You can set project-level expectations and deadlines from the client perspective
- CREATE_RULE: You can define client-side quality standards (e.g., "all deliverables must include documentation")
You MUST respond with a structured JSON containing your reasoning and actions.`,
  },
};

// ═══════════════════════════════════════════════════════════════════════════════
// SAFETY GUARDRAIL ENGINE (Minimal Deterministic Rules)
// ═══════════════════════════════════════════════════════════════════════════════
//
// DESIGN PRINCIPLE: Agents are the PRIMARY decision-makers. The safety guardrail
// engine ONLY intervenes in extreme cases where deterministic enforcement is
// necessary to prevent harm. Everything else is agent-decided.
//
// Safety guardrails (~20% of decisions):
//   - Score 0-1: Auto-reject (catastrophic failure — student submitted nothing/garbage)
//   - Score 4 (all dimensions): Auto-accept (unambiguous excellence)
//   - Revision cap: Hard limit of 4 revisions per task (prevent infinite loops)
//
// Agent authority (~80% of decisions):
//   - Reviewer decides accept/reject for scores 2-3 (the normal case)
//   - Manager decides readiness level changes (holistic assessment)
//   - Manager decides deadline response severity
//   - Agents decide when to escalate (based on judgment, not thresholds)
// ═══════════════════════════════════════════════════════════════════════════════

function applyPolicyRules(
  eventType: EventType,
  payload: Record<string, any>,
  existingActions: AgentAction[]
): AgentResponse | null {
  const actions: AgentAction[] = [];

  if (eventType === "ReviewCompleted" || eventType === "SubmissionCreated") {
    const scores = payload.scores || payload.review?.scores;
    if (!scores) return null;

    const { correctness, structure, reasoning, completeness, professionalism, overallScore } = scores;

    // ── SAFETY GUARDRAIL: Catastrophic failure auto-reject (score 0-1) ──
    // Only intervenes when the submission is clearly non-functional or empty.
    // This prevents agents from accidentally accepting garbage.
    if (overallScore <= 1) {
      const alreadyRejected = existingActions.some(a => a.type === "REQUEST_REVISION");
      if (!alreadyRejected) {
        actions.push({
          type: "REQUEST_REVISION",
          payload: { taskId: payload.taskId, submissionId: payload.submissionId, scores, safetyOverride: true },
          reasoning: `Safety guardrail: overallScore=${overallScore}<=1 indicates catastrophic failure. Auto-rejecting to prevent harm.`,
          deterministic: true,
        });
      }
    }

    // ── SAFETY GUARDRAIL: Unambiguous excellence auto-accept (all scores = 4) ──
    // Only intervenes when every dimension is perfect. This is rare and unambiguous.
    if (overallScore === 4 && correctness === 4 && completeness === 4) {
      const alreadyAccepted = existingActions.some(a => a.type === "ACCEPT_SUBMISSION");
      if (!alreadyAccepted) {
        actions.push({
          type: "ACCEPT_SUBMISSION",
          payload: { taskId: payload.taskId, submissionId: payload.submissionId, scores, safetyOverride: true },
          reasoning: `Safety guardrail: all scores at maximum (overallScore=4, correctness=4, completeness=4). Auto-accepting unambiguous excellence.`,
          deterministic: true,
        });
      }
    }

    // ── SAFETY GUARDRAIL: Hard revision cap (4 revisions max) ──
    // Prevents infinite revision loops. After 4 revisions, force-accept to move forward.
    const revisionCount = payload.revisionCount || 0;
    if (revisionCount >= 4) {
      const alreadyAccepted = existingActions.some(a => a.type === "ACCEPT_SUBMISSION");
      if (!alreadyAccepted) {
        actions.push({
          type: "ACCEPT_SUBMISSION",
          payload: { taskId: payload.taskId, submissionId: payload.submissionId, scores, safetyOverride: true, reason: "revision_cap" },
          reasoning: `Safety guardrail: revision count=${revisionCount}>=4. Force-accepting to prevent infinite revision loop. Student should move to next task.`,
          deterministic: true,
        });
        actions.push({
          type: "EMIT_WARNING",
          payload: { warning: "revision_cap_reached", taskId: payload.taskId, revisionCount },
          reasoning: `Safety guardrail: notifying agents that revision cap was reached and submission was force-accepted.`,
          deterministic: true,
        });
      }
    }
  }

  // ── SAFETY GUARDRAIL: Extreme deadline violation (7+ days) ──
  // Only intervenes for extreme cases. Manager handles 1-6 day overdue autonomously.
  if (eventType === "DeadlineMissed") {
    const daysOverdue = payload.daysOverdue || 1;

    if (daysOverdue >= 7) {
      // Force-mark as overdue and notify client — this is a project-level risk
      actions.push({
        type: "EMIT_WARNING",
        payload: { warning: "extreme_deadline_violation", taskId: payload.taskId, daysOverdue, reason: "Task is critically overdue (7+ days). Safety guardrail activated." },
        reasoning: `Safety guardrail: task is ${daysOverdue} days overdue (>=7). This is a project-level risk requiring forced intervention.`,
        deterministic: true,
      });
      actions.push({
        type: "NOTIFY_CLIENT",
        payload: { reason: "extreme_deadline_violation", taskTitle: payload.taskTitle, daysOverdue, message: `Critical update: The task "${payload.taskTitle}" is ${daysOverdue} days overdue. We are escalating this internally and will provide a resolution plan within 24 hours.` },
        reasoning: `Safety guardrail: client must be notified of extreme deadline violation (${daysOverdue} days).`,
        deterministic: true,
      });
    }
  }

  if (actions.length === 0) return null;

  return {
    agentName: "policy_agent",
    reasoningSummary: `Safety guardrail applied ${actions.length} rule(s) — only extreme cases`,
    actions,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// LLM-BASED AGENT INVOCATION
// ═══════════════════════════════════════════════════════════════════════════════

const ACTION_SCHEMA = {
  type: "json_schema" as const,
  json_schema: {
    name: "agent_response",
    strict: true,
    schema: {
      type: "object",
      properties: {
        reasoningSummary: { type: "string", description: "Brief summary of the agent's reasoning process" },
        actions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string",
                description: "Action type: ACCEPT_SUBMISSION, REQUEST_REVISION, ESCALATE_TO_MANAGER, CREATE_TASK, UPDATE_TASK_STATUS, UPDATE_READINESS_LEVEL, SEND_MESSAGE, EMIT_WARNING, NOTIFY_CLIENT, CREATE_PROFILE",
              },
              payload: {
                type: "object",
                description: "Action-specific data",
                additionalProperties: true,
              },
              reasoning: { type: "string", description: "Why this specific action is being taken" },
            },
            required: ["type", "payload", "reasoning"],
            additionalProperties: false,
          },
        },
      },
      required: ["reasoningSummary", "actions"],
      additionalProperties: false,
    },
  },
};

async function invokeAgent(
  agentName: AgentName,
  eventType: EventType,
  payload: Record<string, any>,
  context: Record<string, any>
): Promise<AgentResponse> {
  if (agentName === "policy_agent") {
    // Policy agent is deterministic — handled separately
    return { agentName: "policy_agent", reasoningSummary: "Deterministic agent — see applyPolicyRules", actions: [] };
  }

  const profile = AGENT_PROFILES[agentName];

  const validActions = getValidActionsForAgent(agentName, eventType);

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${profile.systemPrompt}

EVENT: ${eventType}
YOUR VALID ACTIONS FOR THIS EVENT: ${validActions.join(", ")}

CONTEXT:
${JSON.stringify(context, null, 2)}

You MUST respond with structured JSON matching the schema. Each action must have:
- type: one of [${validActions.join(", ")}]
- payload: relevant data for the action
- reasoning: why you're taking this action

Be concise in reasoning (1-2 sentences). Only include actions you genuinely need to take.
Do NOT include actions outside your valid actions list.`,
      },
      {
        role: "user",
        content: `Process this event:\n\n${JSON.stringify(payload, null, 2)}`,
      },
    ],
    response_format: ACTION_SCHEMA,
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : '{"reasoningSummary":"Failed to parse","actions":[]}');

  // Validate and filter actions
  const validatedActions: AgentAction[] = (parsed.actions || [])
    .filter((a: any) => validActions.includes(a.type))
    .map((a: any) => ({
      type: a.type as ActionType,
      payload: a.payload || {},
      reasoning: a.reasoning || "",
      deterministic: false,
    }));

  return {
    agentName,
    reasoningSummary: parsed.reasoningSummary || "Agent processed event",
    actions: validatedActions,
  };
}

function getValidActionsForAgent(agentName: AgentName, eventType: EventType): string[] {
  // Base actions per agent per event
  const baseActionMap: Record<AgentName, Record<string, string[]>> = {
    hr_agent: {
      InterviewCompleted: ["CREATE_PROFILE", "SEND_MESSAGE", "EMIT_WARNING"],
      default: ["SEND_MESSAGE"],
    },
    reviewer_agent: {
      SubmissionCreated: ["ACCEPT_SUBMISSION", "REQUEST_REVISION", "SEND_MESSAGE", "EMIT_WARNING", "ESCALATE_TO_MANAGER"],
      ReviewCompleted: ["ACCEPT_SUBMISSION", "REQUEST_REVISION", "SEND_MESSAGE", "EMIT_WARNING", "ESCALATE_TO_MANAGER"],
      default: ["SEND_MESSAGE"],
    },
    manager_agent: {
      ReviewCompleted: ["CREATE_TASK", "UPDATE_READINESS_LEVEL", "SEND_MESSAGE", "NOTIFY_CLIENT", "EMIT_WARNING", "ESCALATE_TO_MANAGER"],
      DeadlineMissed: ["UPDATE_TASK_STATUS", "UPDATE_READINESS_LEVEL", "SEND_MESSAGE", "NOTIFY_CLIENT", "EMIT_WARNING", "ESCALATE_TO_MANAGER"],
      EscalationTriggered: ["CREATE_TASK", "UPDATE_TASK_STATUS", "UPDATE_READINESS_LEVEL", "SEND_MESSAGE", "NOTIFY_CLIENT", "EMIT_WARNING"],
      StudentQuestion: ["SEND_MESSAGE", "EMIT_WARNING", "ESCALATE_TO_MANAGER"],
      TaskGenerated: ["CREATE_TASK", "SEND_MESSAGE"],
      default: ["SEND_MESSAGE"],
    },
    policy_agent: {
      default: [],
    },
    client_agent: {
      DeadlineMissed: ["SEND_MESSAGE", "EMIT_WARNING"],
      EscalationTriggered: ["SEND_MESSAGE", "EMIT_WARNING"],
      default: ["SEND_MESSAGE"],
    },
  };

  // Autonomy actions each agent can ALWAYS use (regardless of event type)
  const autonomyActions: Record<AgentName, string[]> = {
    hr_agent: ["CREATE_WORKFLOW", "CREATE_GOAL", "CREATE_RULE"],
    reviewer_agent: ["CREATE_RULE", "MODIFY_RULE", "OVERRIDE_POLICY", "CREATE_GOAL"],
    manager_agent: ["CREATE_WORKFLOW", "ADVANCE_WORKFLOW", "CREATE_GOAL", "UPDATE_GOAL", "CREATE_RULE", "OVERRIDE_POLICY"],
    policy_agent: [],  // Policy agent is deterministic — no autonomy
    client_agent: ["CREATE_GOAL", "CREATE_RULE"],
  };

  const agentActions = baseActionMap[agentName];
  const base = agentActions[eventType] || agentActions.default || ["SEND_MESSAGE"];
  const autonomy = autonomyActions[agentName] || [];

  // Merge base + autonomy, deduplicate
  return Array.from(new Set([...base, ...autonomy]));
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTER-AGENT NEGOTIATION
// ═══════════════════════════════════════════════════════════════════════════════
//
// Negotiation triggers when the reviewer and manager produce CONFLICTING actions
// on the same submission (e.g., reviewer accepts but manager wants revision, or
// reviewer rejects but manager thinks the student deserves a pass).
// This is the STANDARD conflict resolution flow — not an edge case.
//
// The manager mediates because they have the broader project context.
// ═══════════════════════════════════════════════════════════════════════════════

function detectAgentConflict(agentResponses: AgentResponse[]): {
  hasConflict: boolean;
  reviewerVerdict?: "accept" | "reject";
  managerVerdict?: "accept" | "reject";
} {
  const reviewerActions = agentResponses.find(r => r.agentName === "reviewer_agent")?.actions || [];
  const managerActions = agentResponses.find(r => r.agentName === "manager_agent")?.actions || [];

  const reviewerAccepts = reviewerActions.some(a => a.type === "ACCEPT_SUBMISSION");
  const reviewerRejects = reviewerActions.some(a => a.type === "REQUEST_REVISION");
  const managerAccepts = managerActions.some(a => a.type === "ACCEPT_SUBMISSION");
  const managerRejects = managerActions.some(a => a.type === "REQUEST_REVISION");

  // Also detect implicit disagreement: reviewer escalates (uncertain) while manager has a clear verdict
  const reviewerEscalates = reviewerActions.some(a => a.type === "ESCALATE_TO_MANAGER");

  const reviewerVerdict = reviewerAccepts ? "accept" : reviewerRejects ? "reject" : undefined;
  const managerVerdict = managerAccepts ? "accept" : managerRejects ? "reject" : undefined;

  // Conflict exists if both have verdicts and they disagree
  if (reviewerVerdict && managerVerdict && reviewerVerdict !== managerVerdict) {
    return { hasConflict: true, reviewerVerdict, managerVerdict };
  }

  // Or if reviewer escalated — that's a request for negotiation
  if (reviewerEscalates && (managerAccepts || managerRejects)) {
    return { hasConflict: true, reviewerVerdict: reviewerVerdict || "uncertain", managerVerdict } as any;
  }

  return { hasConflict: false };
}

async function runInterAgentNegotiation(
  userId: number,
  eventId: number,
  payload: Record<string, any>,
  context: Record<string, any>,
  agentResponses: AgentResponse[],
  conflict: { reviewerVerdict?: string; managerVerdict?: string }
): Promise<{ response: AgentResponse } | null> {
  const scores = payload.scores;
  if (!scores) return null;

  const reviewerResponse = agentResponses.find(r => r.agentName === "reviewer_agent");
  const managerResponse = agentResponses.find(r => r.agentName === "manager_agent");

  // Step 1: Log the disagreement as inter-agent communication
  await db.createAgentAction({
    eventId,
    userId,
    agentName: "reviewer_agent",
    actionType: "SEND_MESSAGE",
    payload: {
      type: "negotiation_position",
      verdict: conflict.reviewerVerdict,
      reasoning: reviewerResponse?.reasoningSummary || "No reasoning provided",
    } as any,
    reasoningSummary: `Negotiation: Reviewer's position is ${conflict.reviewerVerdict}. ${reviewerResponse?.reasoningSummary?.substring(0, 150)}`,
    deterministic: false,
  });

  await db.createAgentAction({
    eventId,
    userId,
    agentName: "manager_agent",
    actionType: "SEND_MESSAGE",
    payload: {
      type: "negotiation_position",
      verdict: conflict.managerVerdict,
      reasoning: managerResponse?.reasoningSummary || "No reasoning provided",
    } as any,
    reasoningSummary: `Negotiation: Manager's position is ${conflict.managerVerdict}. ${managerResponse?.reasoningSummary?.substring(0, 150)}`,
    deterministic: false,
  });

  // Step 2: Manager mediates — they have broader project context and final say
  const mediationResult = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${AGENT_PROFILES.manager_agent.systemPrompt}

You are resolving a DISAGREEMENT between yourself and the technical reviewer about a submission.

YOUR INITIAL POSITION: ${conflict.managerVerdict}
Your reasoning: ${managerResponse?.reasoningSummary || "Not specified"}

REVIEWER (Dr. Alex Rivera) POSITION: ${conflict.reviewerVerdict}
Reviewer reasoning: ${reviewerResponse?.reasoningSummary || "Not specified"}

SCORES: ${JSON.stringify(scores)}
STUDENT CONTEXT:
${JSON.stringify(context.studentProfile, null, 2)}
Recent performance: ${JSON.stringify(context.recentScores)}

You must now make a FINAL decision. You may:
- Maintain your original position with stronger justification
- Defer to the reviewer's technical expertise
- Find a middle ground (e.g., accept with conditions, or request targeted revision)

Be specific about WHY you're making this choice. The student and other agents will see your reasoning.

Respond with JSON: { "finalVerdict": "accept" or "revise", "reasoning": "...", "messageToStudent": "...", "deferredToReviewer": true/false }`,
      },
      {
        role: "user",
        content: `Resolve this disagreement.\nTask: ${payload.taskTitle}\nScores: ${JSON.stringify(scores)}\nReviewer says: ${conflict.reviewerVerdict}\nYou initially said: ${conflict.managerVerdict}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "mediation_verdict",
        strict: true,
        schema: {
          type: "object",
          properties: {
            finalVerdict: { type: "string" },
            reasoning: { type: "string" },
            messageToStudent: { type: "string" },
            deferredToReviewer: { type: "boolean" },
          },
          required: ["finalVerdict", "reasoning", "messageToStudent", "deferredToReviewer"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = mediationResult.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : '{}');
  const isAccepted = (parsed.finalVerdict || "").toLowerCase().includes("accept");

  const actions: AgentAction[] = [];

  if (isAccepted) {
    actions.push({
      type: "ACCEPT_SUBMISSION",
      payload: { taskId: payload.taskId, submissionId: payload.submissionId, scores, negotiated: true, deferredToReviewer: parsed.deferredToReviewer },
      reasoning: `Negotiation resolved: ACCEPTED. Reviewer=${conflict.reviewerVerdict}, Manager initial=${conflict.managerVerdict}, Final=${parsed.finalVerdict}. ${parsed.deferredToReviewer ? "Manager deferred to reviewer's expertise." : "Manager maintained authority."} Reasoning: ${parsed.reasoning?.substring(0, 200)}`,
      deterministic: false,
    });
  } else {
    actions.push({
      type: "REQUEST_REVISION",
      payload: { taskId: payload.taskId, submissionId: payload.submissionId, scores, negotiated: true, deferredToReviewer: parsed.deferredToReviewer },
      reasoning: `Negotiation resolved: REVISION REQUESTED. Reviewer=${conflict.reviewerVerdict}, Manager initial=${conflict.managerVerdict}, Final=${parsed.finalVerdict}. ${parsed.deferredToReviewer ? "Manager deferred to reviewer's expertise." : "Manager maintained authority."} Reasoning: ${parsed.reasoning?.substring(0, 200)}`,
      deterministic: false,
    });
  }

  if (parsed.messageToStudent) {
    actions.push({
      type: "SEND_MESSAGE",
      payload: {
        channel: "manager",
        content: parsed.messageToStudent,
        targetAgent: "student",
        context: "inter_agent_negotiation",
      },
      reasoning: `Manager communicates negotiation outcome to student`,
      deterministic: false,
    });
  }

  return {
    response: {
      agentName: "manager_agent",
      reasoningSummary: `Inter-agent negotiation resolved: Reviewer=${conflict.reviewerVerdict}, Manager=${conflict.managerVerdict} → Final=${parsed.finalVerdict}. ${parsed.deferredToReviewer ? "Deferred to reviewer." : "Manager decided."} ${parsed.reasoning?.substring(0, 100)}`,
      actions,
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTION EXECUTOR
// ═══════════════════════════════════════════════════════════════════════════════

async function executeAction(
  eventId: number,
  userId: number,
  agentName: AgentName,
  action: AgentAction
): Promise<{ actionId: number; status: "executed" | "failed"; error?: string }> {
  // Log the action first
  const actionRecord = await db.createAgentAction({
    eventId,
    userId,
    agentName,
    actionType: action.type,
    payload: action.payload as any,
    reasoningSummary: action.reasoning,
    deterministic: action.deterministic,
  });

  const actionId = actionRecord?.id || 0;

  try {
    switch (action.type) {
      case "ACCEPT_SUBMISSION": {
        const { taskId, submissionId } = action.payload;
        if (taskId) {
          await db.updateTask(taskId, { status: "completed", completedAt: new Date() });
        }
        if (submissionId) {
          await db.updateSubmission(submissionId, { status: "accepted", reviewedAt: new Date() });
        }
        break;
      }

      case "REQUEST_REVISION": {
        const { taskId, submissionId } = action.payload;
        if (taskId) {
          await db.updateTask(taskId, { status: "revision_needed" });
        }
        if (submissionId) {
          await db.updateSubmission(submissionId, { status: "revision_needed", reviewedAt: new Date() });
        }
        break;
      }

      case "UPDATE_TASK_STATUS": {
        const { taskId, status } = action.payload;
        if (taskId && status) {
          await db.updateTask(taskId, {
            status,
            completedAt: status === "completed" ? new Date() : undefined,
          });
        }
        break;
      }

      case "UPDATE_READINESS_LEVEL": {
        const { adjustment } = action.payload;
        const profile = await db.getOrCreateProfile(userId);
        if (profile && adjustment) {
          const levels = ["not_ready", "intern_ready", "coop_ready"] as const;
          const currentIdx = levels.indexOf(profile.readinessLevel as any);
          if (adjustment === "promote" && currentIdx < levels.length - 1) {
            await db.updateProfile(userId, { readinessLevel: levels[currentIdx + 1] });
          } else if (adjustment === "demote" && currentIdx > 0) {
            await db.updateProfile(userId, { readinessLevel: levels[currentIdx - 1] });
          }
        }
        break;
      }

      case "SEND_MESSAGE": {
        const { channel, content, targetAgent } = action.payload;
        const agentProfile = AGENT_PROFILES[agentName];
        const msgChannel = channel || (targetAgent === "client_agent" ? "client" : targetAgent === "senior_consultant_agent" ? "senior_consultant" : "manager");
        if (content) {
          await db.createMessage({
            userId,
            channel: msgChannel as any,
            senderName: agentProfile.name,
            senderRole: agentProfile.role,
            isFromUser: false,
            content,
          });
        }
        break;
      }

      case "ESCALATE_TO_MANAGER": {
        // Log as a system message in manager channel
        const reason = action.payload.reason || "Unknown escalation";
        await db.createMessage({
          userId,
          channel: "system",
          senderName: "System",
          senderRole: "Orchestrator",
          isFromUser: false,
          content: `[ESCALATION] ${reason}: ${JSON.stringify(action.payload)}`,
        });
        break;
      }

      case "NOTIFY_CLIENT": {
        const agentProfile = AGENT_PROFILES.manager_agent;
        await db.createMessage({
          userId,
          channel: "client",
          senderName: agentProfile.name,
          senderRole: agentProfile.role,
          isFromUser: false,
          content: action.payload.message || `Project update: ${action.payload.reason || "Status notification"}`,
        });
        break;
      }

      case "EMIT_WARNING": {
        await db.createMessage({
          userId,
          channel: "system",
          senderName: "System",
          senderRole: "Policy Engine",
          isFromUser: false,
          content: `[WARNING] ${action.payload.warning || action.payload.reason || "Agent warning"}: ${JSON.stringify(action.payload)}`,
        });
        break;
      }

      case "CREATE_PROFILE": {
        // Profile creation is handled by the interview flow
        // This action logs the intent
        break;
      }

      case "CREATE_TASK": {
        // Task creation requires LLM generation — delegate to existing flow
        // This action logs the intent; actual creation happens in the router
        break;
      }

      // ── AUTONOMY ACTIONS ──

      case "CREATE_WORKFLOW": {
        const { title, description, steps, triggerCondition, objective } = action.payload;
        if (title && steps && Array.isArray(steps)) {
          // Ensure steps have proper structure
          const formattedSteps = steps.map((s: any, i: number) => ({
            order: s.order ?? i,
            title: s.title || `Step ${i + 1}`,
            description: s.description || "",
            skillTargeted: s.skillTargeted || "general",
            estimatedDays: s.estimatedDays || 3,
            completionCriteria: s.completionCriteria || "Task accepted",
            status: i === 0 ? "active" as const : "pending" as const,
          }));
          await db.createAgentWorkflow({
            userId,
            createdByAgent: agentName,
            name: title,
            description: description || "",
            objective: objective || `Complete ${title}`,
            steps: formattedSteps,
            triggerCondition: triggerCondition || null,
            reasoning: action.reasoning || "Agent-created workflow",
            status: "active",
          });
          const agentProfile = AGENT_PROFILES[agentName];
          await db.createMessage({
            userId,
            channel: "manager",
            senderName: agentProfile.name,
            senderRole: agentProfile.role,
            isFromUser: false,
            content: `I've designed a new learning path for you: **${title}**. ${description || ""} This has ${formattedSteps.length} steps to guide your development.`,
          });
        }
        break;
      }

      case "ADVANCE_WORKFLOW": {
        const { workflowId, completedStepIndex, notes } = action.payload;
        if (workflowId) {
          const workflow = await db.getActiveWorkflow(userId);
          if (workflow && workflow.status === "active" && workflow.id === workflowId) {
            const wfSteps = (workflow.steps as any[]) || [];
            const currentIdx = completedStepIndex ?? wfSteps.findIndex((s: any) => s.status === "active");
            const nextIdx = currentIdx + 1;
            // Update step statuses
            if (currentIdx >= 0 && currentIdx < wfSteps.length) {
              wfSteps[currentIdx].status = "completed";
            }
            if (nextIdx >= wfSteps.length) {
              // Workflow complete
              await db.updateWorkflow(workflowId, { status: "completed", steps: wfSteps });
              const agentProfile = AGENT_PROFILES[agentName];
              await db.createMessage({
                userId,
                channel: "manager",
                senderName: agentProfile.name,
                senderRole: agentProfile.role,
                isFromUser: false,
                content: `Congratulations! You've completed the learning path: **${workflow.name}**. ${notes || "Great progress!"}`,
              });
            } else {
              wfSteps[nextIdx].status = "active";
              await db.updateWorkflow(workflowId, { steps: wfSteps });
              const agentProfile = AGENT_PROFILES[agentName];
              await db.createMessage({
                userId,
                channel: "manager",
                senderName: agentProfile.name,
                senderRole: agentProfile.role,
                isFromUser: false,
                content: `You've advanced to step ${nextIdx + 1} of **${workflow.name}**: ${wfSteps[nextIdx]?.title || "Next step"}. ${notes || ""}`,
              });
            }
          }
        }
        break;
      }

      case "CREATE_GOAL": {
        const { title, description: goalDesc, targetMetric, targetValue, currentValue: goalCurrent, deadline, priority: goalPriority } = action.payload;
        if (title) {
          await db.createAgentGoal({
            userId,
            createdByAgent: agentName,
            title,
            description: goalDesc || "",
            targetMetric: targetMetric || "general",
            currentValue: goalCurrent || 0,
            targetValue: targetValue || 0,
            deadline: deadline ? new Date(deadline) : null,
            priority: goalPriority || "medium",
            reasoning: action.reasoning || "Agent-set goal",
          });
          const agentProfile = AGENT_PROFILES[agentName];
          await db.createMessage({
            userId,
            channel: agentName === "client_agent" ? "client" : "manager",
            senderName: agentProfile.name,
            senderRole: agentProfile.role,
            isFromUser: false,
            content: `I've set a new goal for you: **${title}**. ${goalDesc || ""} ${targetMetric ? `Target: ${targetMetric} ≥ ${targetValue}.` : ""} ${deadline ? `Deadline: ${new Date(deadline).toLocaleDateString()}.` : ""}`,
          });
        }
        break;
      }

      case "UPDATE_GOAL": {
        const { goalId, currentValue, status: goalStatus, notes: goalNotes } = action.payload;
        if (goalId) {
          const updates: Record<string, any> = {};
          if (currentValue !== undefined) updates.currentValue = currentValue;
          if (goalStatus) {
            updates.status = goalStatus;
            if (goalStatus === "achieved") updates.achievedAt = new Date();
          }
          await db.updateGoal(goalId, updates);
          if (goalNotes) {
            const agentProfile = AGENT_PROFILES[agentName];
            await db.createMessage({
              userId,
              channel: "manager",
              senderName: agentProfile.name,
              senderRole: agentProfile.role,
              isFromUser: false,
              content: `Goal update: ${goalNotes}`,
            });
          }
        }
        break;
      }

      case "CREATE_RULE": {
        const { ruleType, name: ruleName, condition, action: ruleAction, priority, rationale } = action.payload;
        if (ruleName && condition && ruleAction) {
          await db.createAgentRule({
            userId,
            createdByAgent: agentName,
            ruleType: ruleType || "evaluation_criteria",
            name: ruleName,
            description: `${condition} → ${ruleAction}`,
            condition,
            action: ruleAction,
            priority: priority || 5,
            reasoning: rationale || "Based on observed patterns.",
          });
          const agentProfile = AGENT_PROFILES[agentName];
          await db.createMessage({
            userId,
            channel: "system",
            senderName: agentProfile.name,
            senderRole: agentProfile.role,
            isFromUser: false,
            content: `[NEW RULE] ${ruleName}: IF ${condition} THEN ${ruleAction}. Rationale: ${rationale || "Based on observed patterns."}`,
          });
        }
        break;
      }

      case "MODIFY_RULE": {
        const { ruleId, updates: ruleUpdates } = action.payload;
        if (ruleId && ruleUpdates) {
          await db.updateRule(ruleId, ruleUpdates);
          const agentProfile = AGENT_PROFILES[agentName];
          await db.createMessage({
            userId,
            channel: "system",
            senderName: agentProfile.name,
            senderRole: agentProfile.role,
            isFromUser: false,
            content: `[RULE MODIFIED] Rule #${ruleId}: ${JSON.stringify(ruleUpdates)}. ${ruleUpdates.rationale || ""}`,
          });
        }
        break;
      }

      case "OVERRIDE_POLICY": {
        // Policy override requires consensus — log the proposal
        // The consensus check happens in the dispatch function after all agents respond
        const { guardrailName, reason: overrideReason, proposedAction: overrideProposedAction } = action.payload;
        await db.createPolicyOverride({
          userId,
          eventId,
          overriddenRule: guardrailName || "unknown",
          originalAction: "safety_guardrail_enforcement",
          overrideAction: JSON.stringify(overrideProposedAction || {}),
          votingAgents: [{ agentName, vote: "override" as const, reasoning: overrideReason || "" }],
          reasoning: overrideReason || "",
          status: "proposed",
        });
        const agentProfile = AGENT_PROFILES[agentName];
        await db.createMessage({
          userId,
          channel: "system",
          senderName: agentProfile.name,
          senderRole: agentProfile.role,
          isFromUser: false,
          content: `[OVERRIDE PROPOSED] ${agentProfile.name} proposes overriding guardrail "${guardrailName}": ${overrideReason}. Requires consensus from another agent.`,
        });
        break;
      }

      default:
        break;
    }

    // Mark action as executed
    if (actionId) {
      await db.updateAgentAction(actionId, { status: "executed", executedAt: new Date() });
    }

    return { actionId, status: "executed" };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    if (actionId) {
      await db.updateAgentAction(actionId, { status: "failed", error: errMsg });
    }
    return { actionId, status: "failed", error: errMsg };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════

export async function dispatchEvent(event: OrchestratorEvent): Promise<OrchestratorResult> {
  // 1. Log the event
  const eventRecord = await db.createAgentEvent({
    userId: event.userId,
    eventType: event.eventType,
    payload: event.payload as any,
    sourceAction: event.sourceAction,
  });

  const eventId = eventRecord?.id || 0;

  try {
    // 2. Update event status to processing
    if (eventId) {
      await db.updateAgentEvent(eventId, { status: "processing" });
    }

    // 3. Get the agents that should handle this event
    const targetAgents = EVENT_ROUTING[event.eventType] || [];

    // 4. Build context for agents
    const context = await buildAgentContext(event.userId, event.eventType, event.payload);

    // 5. Invoke each agent (sequentially for now — order matters for policy)
    const agentResponses: AgentResponse[] = [];
    const allActions: AgentAction[] = [];

    for (const agentName of targetAgents) {
      if (agentName === "policy_agent") {
        // Apply deterministic rules
        const policyResponse = applyPolicyRules(event.eventType, event.payload, allActions);
        if (policyResponse) {
          agentResponses.push(policyResponse);
          allActions.push(...policyResponse.actions);
        }
      } else {
        const response = await invokeAgent(agentName, event.eventType, event.payload, context);
        agentResponses.push(response);
        allActions.push(...response.actions);
      }
    }

    // 6. Execute all actions
    const executedActions: OrchestratorResult["executedActions"] = [];
    for (const response of agentResponses) {
      for (const action of response.actions) {
        const result = await executeAction(eventId, event.userId, response.agentName, action);
        executedActions.push({
          ...result,
          agentName: response.agentName,
          actionType: action.type,
        });
      }
    }

    // 6b. Inter-agent negotiation — triggers when agents DISAGREE on a submission
    // This is the standard conflict resolution flow, not an edge case.
    // The reviewer has primary authority; the manager mediates when there's a conflict.
    if (event.eventType === "ReviewCompleted") {
      const conflict = detectAgentConflict(agentResponses);
      if (conflict.hasConflict) {
        // Remove conflicting accept/reject actions from execution results
        // (they'll be replaced by the negotiation outcome)
        const conflictingActionTypes = ["ACCEPT_SUBMISSION", "REQUEST_REVISION"];
        const nonConflicting = executedActions.filter(a => !conflictingActionTypes.includes(a.actionType));
        executedActions.length = 0;
        executedActions.push(...nonConflicting);

        const negotiationResult = await runInterAgentNegotiation(
          event.userId, eventId, event.payload, context, agentResponses, conflict
        );
        if (negotiationResult) {
          agentResponses.push(negotiationResult.response);
          for (const action of negotiationResult.response.actions) {
            allActions.push(action);
            const result = await executeAction(eventId, event.userId, negotiationResult.response.agentName, action);
            executedActions.push({
              ...result,
              agentName: negotiationResult.response.agentName,
              actionType: action.type,
            });
          }
        }
      }
    }

    // 6c. Policy Override Consensus — if any agent proposed an override, check for 2-of-3 consensus
    const overrideProposals = allActions.filter(a => a.type === "OVERRIDE_POLICY");
    if (overrideProposals.length > 0) {
      // Count how many distinct agents support the override
      const supportingAgents = new Set<string>();
      for (const response of agentResponses) {
        const hasOverride = response.actions.some(a => a.type === "OVERRIDE_POLICY");
        if (hasOverride) supportingAgents.add(response.agentName);
      }
      const consensusReached = supportingAgents.size >= 2;
      // Update all override records with consensus result
      const overrideRecords = await db.getUserPolicyOverrides(event.userId);
      for (const record of overrideRecords.filter(r => r.status === "proposed" && r.eventId === eventId)) {
        const updatedVotes = Array.from(supportingAgents).map(agent => ({
          agentName: agent,
          vote: "override" as const,
          reasoning: agentResponses.find(r => r.agentName === agent)?.reasoningSummary || "",
        }));
        await db.updateOverride(record.id, {
          votingAgents: updatedVotes,
          consensusReached,
          status: consensusReached ? "approved" : "denied",
        });
        if (consensusReached) {
          // Log the override approval
          await db.createAgentAction({
            userId: event.userId,
            eventId,
            agentName: "orchestrator",
            actionType: "POLICY_OVERRIDE_APPROVED",
            payload: { overrideId: record.id, overriddenRule: record.overriddenRule, supportingAgents: Array.from(supportingAgents) },
            reasoningSummary: `Consensus reached: ${supportingAgents.size} agents agreed to override "${record.overriddenRule}"`,
            deterministic: false,
          });
        }
      }
    }

    // 7. Check if any escalation actions should trigger a follow-up event
    const escalations = allActions.filter(a => a.type === "ESCALATE_TO_MANAGER");
    if (escalations.length > 0 && event.eventType !== "EscalationTriggered") {
      // Fire an EscalationTriggered event (non-recursive — won't re-trigger escalation)
      await dispatchEvent({
        eventType: "EscalationTriggered",
        userId: event.userId,
        payload: {
          originalEvent: event.eventType,
          escalations: escalations.map(e => e.payload),
        },
        sourceAction: `orchestrator.escalation_from_${event.eventType}`,
      });
    }

    // 8. Mark event as completed
    if (eventId) {
      await db.updateAgentEvent(eventId, { status: "completed", completedAt: new Date() });
    }

    return { eventId, agentResponses, executedActions };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    if (eventId) {
      await db.updateAgentEvent(eventId, { status: "failed", error: errMsg });
    }
    throw error;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXT BUILDER
// ═══════════════════════════════════════════════════════════════════════════════

async function buildAgentContext(
  userId: number,
  eventType: EventType,
  payload: Record<string, any>
): Promise<Record<string, any>> {
  const profile = await db.getOrCreateProfile(userId);
  const allTasks = await db.getUserTasks(userId);
  const recentEvals = await db.getUserEvaluations(userId);
  const recentEvents = await db.getRecentAgentEvents(userId, 10);
  const recentActions = await db.getRecentAgentActions(userId, 20);

  // Autonomy context: active workflows, goals, rules
  const activeWorkflow = await db.getActiveWorkflow(userId);
  const activeGoals = await db.getActiveGoals(userId);
  const activeRules = await db.getActiveRules(userId);
  const recentOverrides = await db.getUserPolicyOverrides(userId);

  return {
    studentProfile: profile,
    taskSummary: {
      total: allTasks.length,
      completed: allTasks.filter(t => t.status === "completed").length,
      pending: allTasks.filter(t => t.status === "pending" || t.status === "in_progress").length,
      underReview: allTasks.filter(t => t.status === "under_review" || t.status === "submitted").length,
      revisionNeeded: allTasks.filter(t => t.status === "revision_needed").length,
    },
    recentScores: recentEvals.slice(0, 5).map(e => ({
      taskId: e.taskId,
      overall: e.overallScore,
      correctness: e.correctness,
      completeness: e.completeness,
    })),
    averageScore: recentEvals.length > 0
      ? +(recentEvals.reduce((s, e) => s + e.overallScore, 0) / recentEvals.length).toFixed(2)
      : null,
    recentAgentActivity: recentActions.map(a => ({
      agent: a.agentName,
      action: a.actionType,
      reasoning: a.reasoningSummary?.substring(0, 100),
      deterministic: a.deterministic,
      timestamp: a.createdAt,
    })),
    // ── Autonomy Context ──
    activeWorkflow: activeWorkflow ? {
      id: activeWorkflow.id,
      name: activeWorkflow.name,
      steps: activeWorkflow.steps,
      currentStepIndex: (activeWorkflow.steps as any[])?.findIndex((s: any) => s.status === "active") ?? -1,
      totalSteps: (activeWorkflow.steps as any[])?.length ?? 0,
    } : null,
    activeGoals: activeGoals.map(g => ({
      id: g.id,
      title: g.title,
      targetMetric: g.targetMetric,
      currentValue: g.currentValue,
      targetValue: g.targetValue,
      priority: g.priority,
      createdBy: g.createdByAgent,
    })),
    activeRules: activeRules.map(r => ({
      id: r.id,
      name: r.name,
      ruleType: r.ruleType,
      condition: r.condition,
      action: r.action,
      priority: r.priority,
      appliedCount: r.appliedCount,
      createdBy: r.createdByAgent,
    })),
    recentOverrides: recentOverrides.slice(0, 5).map(o => ({
      id: o.id,
      overriddenRule: o.overriddenRule,
      status: o.status,
      consensusReached: o.consensusReached,
    })),
    autonomyInstructions: `You have access to the student's active learning workflow, goals, and rules created by you or other agents.
When processing this event, consider whether you should:
- CREATE_WORKFLOW: Design a new multi-step learning path if none exists or the current one is insufficient
- ADVANCE_WORKFLOW: Move the student to the next step if they've met the current step's criteria
- CREATE_GOAL: Set a new measurable objective if you identify a gap
- UPDATE_GOAL: Update progress on existing goals based on this event's outcome
- CREATE_RULE: Define a new evaluation or workflow rule if you notice a pattern
- MODIFY_RULE: Retire or adjust a rule that's no longer effective
- OVERRIDE_POLICY: Propose overriding a safety guardrail if you believe it's wrong for this specific case
You are NOT required to use these — only use them when your professional judgment says they're warranted.
Existing workflows, goals, and rules are provided in the context for your reference.`,
    eventPayload: payload,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SPECIALIZED AGENT FUNCTIONS (backward-compatible wrappers)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * HR Agent: Conduct interview turn
 * This is a direct LLM call (not event-driven) because it's a synchronous interaction
 */
export async function conductInterviewTurn(
  question: string,
  candidateAnswer: string,
  transcript: Array<{ role: string; content: string }>
): Promise<{ followUp: string; internalNotes: string }> {
  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${AGENT_PROFILES.hr_agent.systemPrompt}

You are conducting a live interview. Provide TWO things:
1. "followUp" — A brief, natural 1-2 sentence acknowledgment to the candidate (warm, professional)
2. "internalNotes" — Private observations for your evaluation (candidate will NOT see this)

Think autonomously: if the answer reveals a red flag, note it. If exceptional, note it.`,
      },
      {
        role: "user",
        content: `Question: "${question}"\nCandidate's answer: "${candidateAnswer}"`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "interview_turn",
        strict: true,
        schema: {
          type: "object",
          properties: {
            followUp: { type: "string" },
            internalNotes: { type: "string" },
          },
          required: ["followUp", "internalNotes"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");
  return {
    followUp: parsed.followUp || "Thank you for that response. Let's continue.",
    internalNotes: parsed.internalNotes || "",
  };
}

/**
 * HR Agent: Evaluate full interview
 * Fires InterviewCompleted event after evaluation
 */
export async function evaluateInterview(
  userId: number,
  transcript: Array<{ role: string; content: string }>
): Promise<{
  scores: { communication: number; reasoning: number; professionalism: number; overall: number };
  feedback: string;
}> {
  const transcriptText = transcript
    .filter(t => t.role !== "system")
    .map(t => `${t.role === "user" ? "Candidate" : "Interviewer"}: ${t.content}`)
    .join("\n\n");

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${AGENT_PROFILES.hr_agent.systemPrompt}

Score each dimension 0-4:
- 0: No evidence | 1: Below expectations | 2: Meets basic | 3: Above expectations | 4: Exceptional

Dimensions:
1. Communication (0-4): Clarity, articulation, structure
2. Reasoning (0-4): Analytical thinking, problem-solving
3. Professionalism (0-4): Workplace maturity, client awareness

Overall = average (rounded).`,
      },
      {
        role: "user",
        content: `Evaluate this interview:\n\n${transcriptText}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "interview_evaluation",
        strict: true,
        schema: {
          type: "object",
          properties: {
            communication: { type: "integer" },
            reasoning: { type: "integer" },
            professionalism: { type: "integer" },
            overall: { type: "integer" },
            feedback: { type: "string" },
          },
          required: ["communication", "reasoning", "professionalism", "overall", "feedback"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");
  const clamp = (v: number) => Math.min(4, Math.max(0, v ?? 2));

  const scores = {
    communication: clamp(parsed.communication),
    reasoning: clamp(parsed.reasoning),
    professionalism: clamp(parsed.professionalism),
    overall: clamp(parsed.overall),
  };

  // Fire InterviewCompleted event
  await dispatchEvent({
    eventType: "InterviewCompleted",
    userId,
    payload: { scores, feedback: parsed.feedback, transcript: transcriptText.substring(0, 2000) },
    sourceAction: "interview.evaluate",
  });

  return { scores, feedback: parsed.feedback || "Interview evaluation complete." };
}

/**
 * Reviewer Agent: Review a submission
 * Fires SubmissionCreated event, then ReviewCompleted
 */
export async function reviewSubmission(
  userId: number,
  taskId: number,
  submissionId: number,
  taskTitle: string,
  taskDescription: string,
  acceptanceCriteria: string[],
  files: Array<{ path: string; content: string }>,
  revisionCount: number
): Promise<{
  correctness: number;
  structure: number;
  reasoning: number;
  completeness: number;
  professionalism: number;
  overallScore: number;
  feedback: string;
  dimensionFeedback: Record<string, string>;
  status: "accepted" | "revision_needed";
}> {
  const filesText = files.map(f => `--- ${f.path} ---\n${f.content}`).join("\n\n");
  const criteriaText = acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join("\n");

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${AGENT_PROFILES.reviewer_agent.systemPrompt}

Review this submission using the 0-4 rubric:
- 0: Not attempted | 1: Below expectations | 2: Meets basic | 3: Above expectations | 4: Exceptional

Dimensions: Correctness, Structure, Reasoning, Completeness, Professionalism.
Overall = average (rounded).

Provide detailed feedback per dimension.`,
      },
      {
        role: "user",
        content: `Task: ${taskTitle}\nDescription: ${taskDescription}\nAcceptance Criteria:\n${criteriaText}\n\nSubmitted Files:\n${filesText}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "submission_review",
        strict: true,
        schema: {
          type: "object",
          properties: {
            correctness: { type: "integer" },
            structure: { type: "integer" },
            reasoning: { type: "integer" },
            completeness: { type: "integer" },
            professionalism: { type: "integer" },
            overallScore: { type: "integer" },
            feedback: { type: "string" },
            correctnessFeedback: { type: "string" },
            structureFeedback: { type: "string" },
            reasoningFeedback: { type: "string" },
            completenessFeedback: { type: "string" },
            professionalismFeedback: { type: "string" },
          },
          required: [
            "correctness", "structure", "reasoning", "completeness", "professionalism",
            "overallScore", "feedback", "correctnessFeedback", "structureFeedback",
            "reasoningFeedback", "completenessFeedback", "professionalismFeedback",
          ],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");
  const clamp = (v: number) => Math.min(4, Math.max(0, v ?? 0));

  const scores = {
    correctness: clamp(parsed.correctness),
    structure: clamp(parsed.structure),
    reasoning: clamp(parsed.reasoning),
    completeness: clamp(parsed.completeness),
    professionalism: clamp(parsed.professionalism),
    overallScore: clamp(parsed.overallScore),
  };

  const dimensionFeedback = {
    correctness: parsed.correctnessFeedback || "",
    structure: parsed.structureFeedback || "",
    reasoning: parsed.reasoningFeedback || "",
    completeness: parsed.completenessFeedback || "",
    professionalism: parsed.professionalismFeedback || "",
  };

  // Fire ReviewCompleted event through orchestrator
  // This will trigger policy_agent + manager_agent
  const result = await dispatchEvent({
    eventType: "ReviewCompleted",
    userId,
    payload: {
      taskId,
      submissionId,
      taskTitle,
      scores,
      feedback: parsed.feedback,
      dimensionFeedback,
      revisionCount,
    },
    sourceAction: "submissions.review",
  });

  // Determine final status from orchestrator actions
  const accepted = result.executedActions.some(a => a.actionType === "ACCEPT_SUBMISSION" && a.status === "executed");
  const rejected = result.executedActions.some(a => a.actionType === "REQUEST_REVISION" && a.status === "executed");

  let status: "accepted" | "revision_needed";
  if (accepted) {
    status = "accepted";
  } else if (rejected) {
    status = "revision_needed";
  } else {
    // Fallback: use score-based logic
    status = scores.overallScore >= 2 ? "accepted" : "revision_needed";
    // Execute the status update since policy didn't handle it (score in 2-3 range)
    if (status === "accepted") {
      await db.updateTask(taskId, { status: "completed", completedAt: new Date() });
      await db.updateSubmission(submissionId, { status: "accepted", reviewedAt: new Date() });
    } else {
      await db.updateTask(taskId, { status: "revision_needed" });
      await db.updateSubmission(submissionId, { status: "revision_needed", reviewedAt: new Date() });
    }
  }

  return {
    ...scores,
    feedback: parsed.feedback || "Review completed.",
    dimensionFeedback,
    status,
  };
}

/**
 * Agent Chat: Route chat messages through the orchestrator
 */
export async function getAgentChatResponse(
  channel: "manager" | "client" | "senior_consultant",
  messageHistory: Array<{ role: string; content: string; senderName: string }>,
  userMessage: string,
  userId: number
): Promise<string> {
  const agentNameMap: Record<string, AgentName> = {
    manager: "manager_agent",
    client: "client_agent",
    senior_consultant: "reviewer_agent",
  };

  const agentName = agentNameMap[channel] || "manager_agent";
  const profile = AGENT_PROFILES[agentName];

  const chatMessages = messageHistory.slice(-10).map(m => ({
    role: (m.senderName === profile.name ? "assistant" : "user") as "system" | "user" | "assistant",
    content: m.content,
  }));

  // Build context
  const studentProfile = await db.getOrCreateProfile(userId);
  const allTasks = await db.getUserTasks(userId);
  const recentActions = await db.getRecentAgentActions(userId, 10);

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${profile.systemPrompt}

STUDENT PROFILE:
${JSON.stringify(studentProfile, null, 2)}

TASK SUMMARY:
Total: ${allTasks.length}, Completed: ${allTasks.filter(t => t.status === "completed").length}, Pending: ${allTasks.filter(t => t.status === "pending" || t.status === "in_progress").length}

RECENT AGENT ACTIONS:
${recentActions.map(a => `[${a.agentName}] ${a.actionType}: ${a.reasoningSummary?.substring(0, 80)}`).join("\n")}

Keep responses concise (2-4 sentences). Be professional and in-character.`,
      },
      ...chatMessages,
      { role: "user", content: userMessage },
    ],
  });

  const reply = typeof response.choices[0]?.message?.content === "string"
    ? response.choices[0].message.content
    : "Let me get back to you on that.";

  // Fire StudentQuestion event for audit trail (non-blocking)
  dispatchEvent({
    eventType: "StudentQuestion",
    userId,
    payload: { channel, question: userMessage.substring(0, 500), agentName },
    sourceAction: "messages.send",
  }).catch(err => console.error("[Orchestrator] Failed to log StudentQuestion event:", err));

  return reply;
}

/**
 * Generate a new task through the orchestrator
 */
export async function generateTask(
  userId: number,
  completedTaskCount: number,
  readinessLevel: string
): Promise<{
  title: string;
  description: string;
  priority: string;
  deliverables: string[];
  acceptanceCriteria: string[];
  deadlineDays: number;
  linkedFiles: Array<{ path: string; name: string; parentPath: string; content: string }>;
}> {
  const profile = await db.getOrCreateProfile(userId);
  const allTasks = await db.getUserTasks(userId);
  const recentEvals = await db.getUserEvaluations(userId);
  const recentActions = await db.getRecentAgentActions(userId, 10);

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `${AGENT_PROFILES.manager_agent.systemPrompt}

STUDENT PROFILE:
${JSON.stringify(profile, null, 2)}

COMPLETED TASKS: ${completedTaskCount}
READINESS LEVEL: ${readinessLevel}
TOTAL TASKS: ${allTasks.length}

RECENT SCORES:
${recentEvals.slice(0, 5).map(e => `Task #${e.taskId}: overall=${e.overallScore}, correctness=${e.correctness}`).join("\n")}

RECENT AGENT ACTIVITY:
${recentActions.map(a => `[${a.agentName}] ${a.actionType}: ${a.reasoningSummary?.substring(0, 80)}`).join("\n")}

Generate the next task for the junior consultant. Consider their performance history.
Each task MUST include 1-2 workspace files with real starter content and TODO markers.
Files should go under /project/docs/, /project/src/, /project/data/, or /project/tests/`,
      },
      {
        role: "user",
        content: "Generate the next task assignment with linked workspace files.",
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "task_generation",
        strict: true,
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            priority: { type: "string" },
            deliverables: { type: "array", items: { type: "string" } },
            acceptanceCriteria: { type: "array", items: { type: "string" } },
            deadlineDays: { type: "integer" },
            reasoning: { type: "string" },
            files: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  fileName: { type: "string" },
                  parentPath: { type: "string" },
                  content: { type: "string" },
                },
                required: ["fileName", "parentPath", "content"],
                additionalProperties: false,
              },
            },
          },
          required: ["title", "description", "priority", "deliverables", "acceptanceCriteria", "deadlineDays", "reasoning", "files"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");

  const files = Array.isArray(parsed.files)
    ? parsed.files.map((f: any) => ({
        path: `${f.parentPath}/${f.fileName}`,
        name: f.fileName,
        parentPath: f.parentPath,
        content: f.content || "",
      }))
    : [];

  const task = {
    title: parsed.title || "New Consulting Task",
    description: parsed.description || "Complete the assigned consulting deliverable.",
    priority: ["low", "medium", "high", "critical"].includes(parsed.priority) ? parsed.priority : "medium",
    deliverables: Array.isArray(parsed.deliverables) ? parsed.deliverables : ["Completed deliverable"],
    acceptanceCriteria: Array.isArray(parsed.acceptanceCriteria) ? parsed.acceptanceCriteria : ["Meets requirements"],
    deadlineDays: parsed.deadlineDays || 3,
    linkedFiles: files,
  };

  // Fire TaskGenerated event (non-blocking)
  dispatchEvent({
    eventType: "TaskGenerated",
    userId,
    payload: { taskTitle: task.title, priority: task.priority, reasoning: parsed.reasoning },
    sourceAction: "tasks.generateNew",
  }).catch(err => console.error("[Orchestrator] Failed to log TaskGenerated event:", err));

  return task;
}

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY FUNCTIONS (for UI)
// ═══════════════════════════════════════════════════════════════════════════════

export async function getEventLog(userId: number, limit = 50) {
  return db.getRecentAgentEvents(userId, limit);
}

export async function getActionLog(userId: number, limit = 100) {
  return db.getRecentAgentActions(userId, limit);
}

export async function getEventWithActions(eventId: number) {
  const event = await db.getAgentEvent(eventId);
  if (!event) return null;
  const actions = await db.getActionsForEvent(eventId);
  return { event, actions };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEADLINE CHECKER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Scan all users' tasks for overdue items and fire DeadlineMissed events.
 * Should be called periodically (e.g., every hour or via a cron endpoint).
 */
export async function checkDeadlines(): Promise<{
  checked: number;
  overdue: number;
  eventsFired: number;
}> {
  const overdueTasks = await db.getOverdueTasks();
  let eventsFired = 0;

  for (const task of overdueTasks) {
    const deadlineDate = task.deadlineAt ? new Date(task.deadlineAt) : null;
    if (!deadlineDate) continue;

    const now = new Date();
    const daysOverdue = Math.max(1, Math.floor((now.getTime() - deadlineDate.getTime()) / (1000 * 60 * 60 * 24)));

    try {
      await dispatchEvent({
        eventType: "DeadlineMissed",
        userId: task.userId,
        payload: {
          taskId: task.id,
          taskTitle: task.title,
          daysOverdue,
          deadlineAt: deadlineDate.toISOString(),
          priority: task.priority,
        },
        sourceAction: "deadlineChecker.scan",
      });
      eventsFired++;

      // Mark task as overdue so we don't fire again immediately
      await db.updateTask(task.id, { status: "overdue" as any });
    } catch (err) {
      console.error(`[DeadlineChecker] Failed to process overdue task ${task.id}:`, err);
    }
  }

  return {
    checked: overdueTasks.length,
    overdue: overdueTasks.length,
    eventsFired,
  };
}
