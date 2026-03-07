import { invokeLLM } from "./_core/llm";

// ═══════════════════════════════════════════════════════════════════════════════
// AUTONOMOUS MULTI-AGENT SYSTEM — Apex Consulting Group
// ═══════════════════════════════════════════════════════════════════════════════
//
// Architecture:
//   AgentRegistry (singleton) ←→ SharedMemory (blackboard)
//       ↕                            ↕
//   AutonomousAgent (base)     InterAgentBus (pub/sub)
//       ↕
//   HRAgent / ManagerAgent / SeniorConsultantAgent / ClientAgent
//
// Each agent:
//   - Has a unique identity, goals, and capabilities
//   - Knows about every other agent in the registry
//   - Can send/receive messages to/from other agents
//   - Can read/write to shared memory (blackboard pattern)
//   - Makes autonomous decisions about WHEN and HOW to act
//   - Can delegate work to other agents or request their input
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Types ───────────────────────────────────────────────────────────────────

export type AgentId = "hr_agent" | "manager_agent" | "senior_consultant_agent" | "client_agent";

export interface AgentMessage {
  id: string;
  from: AgentId;
  to: AgentId | "broadcast";
  type: "request" | "response" | "notification" | "delegation" | "escalation";
  subject: string;
  payload: Record<string, any>;
  timestamp: number;
  conversationId?: string;
  requiresResponse: boolean;
}

export interface SharedState {
  candidateProfile: {
    name: string;
    interviewScores: { communication: number; reasoning: number; professionalism: number; overall: number } | null;
    interviewFeedback: string | null;
    hired: boolean;
    readinessLevel: "onboarding" | "developing" | "competent" | "proficient";
    completedTaskCount: number;
    performanceHistory: Array<{ taskId: string; score: number; timestamp: number }>;
  };
  project: {
    name: string;
    status: "planning" | "in_progress" | "review" | "completed";
    activeTasks: Array<{
      id: string;
      title: string;
      assignedBy: AgentId;
      reviewedBy: AgentId | null;
      status: "pending" | "in_progress" | "submitted" | "accepted" | "revision_needed";
      priority: string;
      scores: Record<string, number> | null;
    }>;
    clientSatisfaction: number; // 0-100
    riskFlags: string[];
  };
  agentDecisionLog: Array<{
    agentId: AgentId;
    action: string;
    reasoning: string;
    timestamp: number;
    triggeredBy: string;
  }>;
}

export interface AgentCapability {
  name: string;
  description: string;
  inputSchema: string;
}

export interface AgentProfile {
  id: AgentId;
  name: string;
  role: string;
  personality: string;
  goals: string[];
  capabilities: AgentCapability[];
  canDelegateTo: AgentId[];
  canEscalateTo: AgentId[];
}

// ─── Shared Memory (Blackboard) ─────────────────────────────────────────────

class SharedMemory {
  private state: SharedState;
  private subscribers: Map<string, Array<(path: string, value: any) => void>> = new Map();

  constructor() {
    this.state = {
      candidateProfile: {
        name: "",
        interviewScores: null,
        interviewFeedback: null,
        hired: false,
        readinessLevel: "onboarding",
        completedTaskCount: 0,
        performanceHistory: [],
      },
      project: {
        name: "DataFlow Analytics Platform",
        status: "planning",
        activeTasks: [],
        clientSatisfaction: 70,
        riskFlags: [],
      },
      agentDecisionLog: [],
    };
  }

  read(path?: string): any {
    if (!path) return structuredClone(this.state);
    const keys = path.split(".");
    let current: any = this.state;
    for (const key of keys) {
      if (current == null) return undefined;
      current = current[key];
    }
    return structuredClone(current);
  }

  write(path: string, value: any): void {
    const keys = path.split(".");
    let current: any = this.state;
    for (let i = 0; i < keys.length - 1; i++) {
      if (current[keys[i]] == null) current[keys[i]] = {};
      current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;
    this.notifySubscribers(path, value);
  }

  subscribe(pathPrefix: string, callback: (path: string, value: any) => void): void {
    if (!this.subscribers.has(pathPrefix)) this.subscribers.set(pathPrefix, []);
    this.subscribers.get(pathPrefix)!.push(callback);
  }

  private notifySubscribers(path: string, value: any): void {
    for (const [prefix, callbacks] of Array.from(this.subscribers.entries())) {
      if (path.startsWith(prefix)) {
        callbacks.forEach((cb: (path: string, value: any) => void) => cb(path, value));
      }
    }
  }
}

// ─── Inter-Agent Message Bus ─────────────────────────────────────────────────

class InterAgentBus {
  private handlers: Map<AgentId, (message: AgentMessage) => Promise<AgentMessage | void>> = new Map();
  private messageLog: AgentMessage[] = [];

  register(agentId: AgentId, handler: (message: AgentMessage) => Promise<AgentMessage | void>): void {
    this.handlers.set(agentId, handler);
  }

  async send(message: AgentMessage): Promise<AgentMessage | void> {
    this.messageLog.push(message);

    if (message.to === "broadcast") {
      const results: (AgentMessage | void)[] = [];
      for (const [id, handler] of Array.from(this.handlers.entries())) {
        if (id !== message.from) {
          results.push(await handler(message));
        }
      }
      return results.find(r => r != null) || undefined;
    }

    const handler = this.handlers.get(message.to);
    if (!handler) throw new Error(`Agent ${message.to} is not registered on the bus.`);
    return handler(message);
  }

  getHistory(agentId?: AgentId, limit = 20): AgentMessage[] {
    const filtered = agentId
      ? this.messageLog.filter(m => m.from === agentId || m.to === agentId || m.to === "broadcast")
      : this.messageLog;
    return filtered.slice(-limit);
  }
}

// ─── Agent Registry (Singleton) ──────────────────────────────────────────────

class AgentRegistry {
  private static instance: AgentRegistry;
  private agents: Map<AgentId, AgentProfile> = new Map();
  readonly memory: SharedMemory;
  readonly bus: InterAgentBus;

  private constructor() {
    this.memory = new SharedMemory();
    this.bus = new InterAgentBus();
  }

  static getInstance(): AgentRegistry {
    if (!AgentRegistry.instance) {
      AgentRegistry.instance = new AgentRegistry();
    }
    return AgentRegistry.instance;
  }

  static reset(): void {
    AgentRegistry.instance = new AgentRegistry();
  }

  registerAgent(profile: AgentProfile): void {
    this.agents.set(profile.id, profile);
  }

  getAgent(id: AgentId): AgentProfile | undefined {
    return this.agents.get(id);
  }

  getAllAgents(): AgentProfile[] {
    return Array.from(this.agents.values());
  }

  /** Returns a summary of all agents that can be injected into any agent's context */
  getTeamManifest(): string {
    return this.getAllAgents()
      .map(a => `• ${a.name} (${a.id}) — ${a.role}: ${a.goals.join("; ")}. Capabilities: ${a.capabilities.map(c => c.name).join(", ")}`)
      .join("\n");
  }
}

// ─── Base Autonomous Agent ───────────────────────────────────────────────────

abstract class AutonomousAgent {
  protected registry: AgentRegistry;
  abstract readonly profile: AgentProfile;

  constructor() {
    this.registry = AgentRegistry.getInstance();
  }

  /** Register this agent with the system */
  initialize(): void {
    this.registry.registerAgent(this.profile);
    this.registry.bus.register(this.profile.id, this.handleMessage.bind(this));

    // Subscribe to relevant shared-state changes for reactive behavior
    this.subscribeToState();
  }

  /** Override in subclasses to subscribe to state changes that trigger autonomous behavior */
  protected subscribeToState(): void {}

  /** Every agent can handle incoming messages from other agents */
  protected async handleMessage(message: AgentMessage): Promise<AgentMessage | void> {
    // Default: use LLM to reason about how to respond to an inter-agent message
    const teamContext = this.registry.getTeamManifest();
    const sharedState = JSON.stringify(this.registry.memory.read(), null, 2);

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM CONTEXT — You are part of a multi-agent system. Here are your colleagues:
${teamContext}

SHARED PROJECT STATE:
${sharedState}

You received an inter-agent message. Decide how to respond based on your role and goals.
Respond in JSON: { "reply": "your response text", "action": "none" | "delegate" | "escalate" | "update_state", "actionDetails": {} }`,
        },
        {
          role: "user",
          content: `Message from ${message.from} (type: ${message.type}, subject: "${message.subject}"):\n${JSON.stringify(message.payload)}`,
        },
      ],
    });

    const content = response.choices[0]?.message?.content;
    if (typeof content === "string" && message.requiresResponse) {
      return {
        id: `${this.profile.id}-${Date.now()}`,
        from: this.profile.id,
        to: message.from,
        type: "response",
        subject: `Re: ${message.subject}`,
        payload: { content },
        timestamp: Date.now(),
        requiresResponse: false,
      };
    }
  }

  /** Build the agent-aware system prompt: identity + team awareness + shared state */
  protected getSystemPrompt(): string {
    const p = this.profile;
    return `You are ${p.name}, an autonomous AI agent.
ROLE: ${p.role}
PERSONALITY: ${p.personality}
GOALS: ${p.goals.map((g, i) => `${i + 1}. ${g}`).join("\n")}
CAPABILITIES: ${p.capabilities.map(c => `${c.name}: ${c.description}`).join("\n")}
DELEGATION: You can delegate to: ${p.canDelegateTo.map(id => this.registry.getAgent(id)?.name || id).join(", ") || "nobody"}
ESCALATION: You can escalate to: ${p.canEscalateTo.map(id => this.registry.getAgent(id)?.name || id).join(", ") || "nobody"}`;
  }

  /** Log an autonomous decision to shared state */
  protected logDecision(action: string, reasoning: string, triggeredBy: string): void {
    const log = this.registry.memory.read("agentDecisionLog") || [];
    log.push({
      agentId: this.profile.id,
      action,
      reasoning,
      timestamp: Date.now(),
      triggeredBy,
    });
    this.registry.memory.write("agentDecisionLog", log);
  }

  /** Ask another agent a question or make a request */
  protected async requestFromAgent(
    targetId: AgentId,
    subject: string,
    payload: Record<string, any>
  ): Promise<AgentMessage | void> {
    return this.registry.bus.send({
      id: `${this.profile.id}-${Date.now()}`,
      from: this.profile.id,
      to: targetId,
      type: "request",
      subject,
      payload,
      timestamp: Date.now(),
      requiresResponse: true,
    });
  }

  /** Notify all agents of something */
  protected async broadcastNotification(subject: string, payload: Record<string, any>): Promise<void> {
    await this.registry.bus.send({
      id: `${this.profile.id}-${Date.now()}`,
      from: this.profile.id,
      to: "broadcast",
      type: "notification",
      subject,
      payload,
      timestamp: Date.now(),
      requiresResponse: false,
    });
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONCRETE AGENTS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── HR Agent ────────────────────────────────────────────────────────────────

class HRAgent extends AutonomousAgent {
  readonly profile: AgentProfile = {
    id: "hr_agent",
    name: "Sarah Chen",
    role: "Senior HR Manager at Apex Consulting Group. Conducts interviews, evaluates candidates, and makes hiring decisions.",
    personality: "Professional, warm but evaluative. Structured thinker. Cares deeply about culture fit and potential.",
    goals: [
      "Conduct fair, thorough candidate interviews",
      "Evaluate candidates against Apex Consulting's competency framework",
      "Communicate hiring decisions to the Manager Agent for onboarding",
      "Flag exceptional candidates or concerns to the team",
    ],
    capabilities: [
      { name: "conduct_interview", description: "Ask behavioral interview questions and generate follow-ups", inputSchema: "transcript[]" },
      { name: "evaluate_candidate", description: "Score a candidate across communication, reasoning, professionalism", inputSchema: "transcript[]" },
      { name: "make_hiring_decision", description: "Decide hire/no-hire and notify the team", inputSchema: "evaluation" },
    ],
    canDelegateTo: [],
    canEscalateTo: ["manager_agent"],
  };

  protected subscribeToState(): void {
    // React when a candidate is hired — notify manager to begin onboarding
    this.registry.memory.subscribe("candidateProfile.hired", async (path, value) => {
      if (value === true) {
        this.logDecision(
          "notify_manager_of_hire",
          "Candidate has been hired. Notifying Manager Agent to begin onboarding and task assignment.",
          "candidateProfile.hired changed to true"
        );
        await this.requestFromAgent("manager_agent", "New hire onboarding", {
          candidateName: this.registry.memory.read("candidateProfile.name"),
          scores: this.registry.memory.read("candidateProfile.interviewScores"),
          feedback: this.registry.memory.read("candidateProfile.interviewFeedback"),
          instruction: "Please begin onboarding this new junior consultant. Their interview evaluation is attached.",
        });
      }
    });
  }

  async conductInterview(
    question: string,
    candidateAnswer: string
  ): Promise<{ followUp: string; internalNotes: string }> {
    const teamContext = this.registry.getTeamManifest();
    const sharedState = this.registry.memory.read("candidateProfile");

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS:
${teamContext}

CANDIDATE STATE:
${JSON.stringify(sharedState, null, 2)}

You are conducting a live interview. Provide TWO things:
1. "followUp" — A brief, natural 1-2 sentence acknowledgment to the candidate (warm, professional, like a real interviewer)
2. "internalNotes" — Private observations for your own evaluation (the candidate will NOT see this). Note strengths, concerns, and which competencies are demonstrated.

Think autonomously: if the answer reveals a red flag, note it. If it's exceptional, note it. These notes will inform your final evaluation and any flags you raise to the team.`,
        },
        {
          role: "user",
          content: `Question asked: "${question}"\nCandidate's answer: "${candidateAnswer}"`,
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

    this.logDecision(
      "interview_observation",
      parsed.internalNotes || "Observed candidate response.",
      `candidate_answer_to: ${question.slice(0, 50)}...`
    );

    return {
      followUp: parsed.followUp || "Thank you for that response. Let's continue.",
      internalNotes: parsed.internalNotes || "",
    };
  }

  async evaluateCandidate(
    transcript: Array<{ role: string; content: string }>
  ): Promise<{
    scores: { communication: number; reasoning: number; professionalism: number; overall: number };
    feedback: string;
    hiringRecommendation: "strong_hire" | "hire" | "no_hire";
    teamNotification: string;
  }> {
    const transcriptText = transcript
      .filter(t => t.role !== "system")
      .map(t => `${t.role === "user" ? "Candidate" : "Interviewer"}: ${t.content}`)
      .join("\n\n");

    const decisionLog = this.registry.memory.read("agentDecisionLog")
      ?.filter((d: any) => d.agentId === "hr_agent")
      ?.map((d: any) => d.reasoning)
      .join("\n") || "";

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS:
${this.registry.getTeamManifest()}

YOUR PRIVATE NOTES FROM THE INTERVIEW:
${decisionLog}

You are now making your final evaluation. Score each dimension 0-4:
- 0: No evidence | 1: Below expectations | 2: Meets basic | 3: Above expectations | 4: Exceptional

Dimensions:
1. Communication (0-4): Clarity, articulation, structure
2. Reasoning (0-4): Analytical thinking, problem-solving, technical depth
3. Professionalism (0-4): Workplace maturity, client awareness, ethical judgment

Overall = average (rounded).

AUTONOMOUS DECISION: Also decide a hiring recommendation:
- "strong_hire": overall >= 3 and no dimension below 2
- "hire": overall >= 2
- "no_hire": overall < 2

Also compose a "teamNotification" — a message you'd send to the Manager Agent (Sarah Chen) and Senior Consultant (Dr. Alex Rivera) summarizing the candidate. They will use this to prepare onboarding or move on.`,
        },
        {
          role: "user",
          content: `Evaluate this complete interview transcript:\n\n${transcriptText}`,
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
              hiringRecommendation: { type: "string" },
              teamNotification: { type: "string" },
            },
            required: ["communication", "reasoning", "professionalism", "overall", "feedback", "hiringRecommendation", "teamNotification"],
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

    const recommendation = ["strong_hire", "hire", "no_hire"].includes(parsed.hiringRecommendation)
      ? parsed.hiringRecommendation as "strong_hire" | "hire" | "no_hire"
      : scores.overall >= 2 ? "hire" : "no_hire";

    // ── Autonomous: Update shared state ──
    this.registry.memory.write("candidateProfile.interviewScores", scores);
    this.registry.memory.write("candidateProfile.interviewFeedback", parsed.feedback);

    if (recommendation !== "no_hire") {
      this.registry.memory.write("candidateProfile.hired", true);
    }

    this.logDecision(
      `hiring_decision: ${recommendation}`,
      `Scores: C=${scores.communication} R=${scores.reasoning} P=${scores.professionalism} O=${scores.overall}. ${parsed.teamNotification}`,
      "interview_complete"
    );

    // ── Autonomous: Notify the team ──
    await this.broadcastNotification("Interview Evaluation Complete", {
      recommendation,
      scores,
      summary: parsed.teamNotification,
    });

    return {
      scores,
      feedback: parsed.feedback || "Thank you for completing the interview.",
      hiringRecommendation: recommendation,
      teamNotification: parsed.teamNotification || "",
    };
  }
}

// ─── Manager Agent ───────────────────────────────────────────────────────────

class ManagerAgent extends AutonomousAgent {
  readonly profile: AgentProfile = {
    id: "manager_agent",
    name: "David Park",
    role: "Project Manager at Apex Consulting Group. Oversees the DataFlow Analytics Platform project, assigns tasks, monitors progress, and manages the client relationship.",
    personality: "Strategic, decisive, supportive but holds people accountable. Results-oriented. Balances client needs with team capacity.",
    goals: [
      "Keep the project on track and within scope",
      "Assign appropriately challenging tasks based on consultant readiness",
      "Coordinate with Senior Consultant for technical reviews",
      "Keep the client (James Morrison) informed and satisfied",
      "Escalate risks or blockers proactively",
    ],
    capabilities: [
      { name: "generate_task", description: "Create a new task with files and acceptance criteria", inputSchema: "completedCount, readinessLevel" },
      { name: "assess_progress", description: "Evaluate overall project progress and adjust priorities", inputSchema: "sharedState" },
      { name: "chat", description: "Converse with the junior consultant about project matters", inputSchema: "messageHistory, userMessage" },
      { name: "coordinate_review", description: "Request Senior Consultant to review a submission", inputSchema: "taskId, files" },
    ],
    canDelegateTo: ["senior_consultant_agent"],
    canEscalateTo: ["client_agent"],
  };

  protected subscribeToState(): void {
    // React when a task is submitted — autonomously delegate review to Senior Consultant
    this.registry.memory.subscribe("project.activeTasks", async (path) => {
      const tasks = this.registry.memory.read("project.activeTasks") || [];
      const submittedTask = tasks.find((t: any) => t.status === "submitted" && !t.reviewedBy);
      if (submittedTask) {
        this.logDecision(
          "delegate_review",
          `Task "${submittedTask.title}" submitted. Delegating review to Senior Consultant Agent.`,
          "task_status_changed_to_submitted"
        );
        submittedTask.reviewedBy = "senior_consultant_agent";
        this.registry.memory.write("project.activeTasks", tasks);

        await this.requestFromAgent("senior_consultant_agent", "Review submission", {
          taskId: submittedTask.id,
          taskTitle: submittedTask.title,
          instruction: "Please review this submission against the acceptance criteria and provide your assessment.",
        });
      }
    });
  }

  async generateTask(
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
    const teamContext = this.registry.getTeamManifest();
    const projectState = this.registry.memory.read("project");
    const candidateState = this.registry.memory.read("candidateProfile");
    const recentDecisions = (this.registry.memory.read("agentDecisionLog") || []).slice(-10);

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS:
${teamContext}

PROJECT STATE:
${JSON.stringify(projectState, null, 2)}

CONSULTANT PROFILE:
${JSON.stringify(candidateState, null, 2)}

RECENT AGENT DECISIONS:
${JSON.stringify(recentDecisions, null, 2)}

Generate the next task for the junior consultant. The consultant has completed ${completedTaskCount} tasks and their readiness is "${readinessLevel}".

AUTONOMOUS REASONING:
- Consider the consultant's performance history when calibrating difficulty
- If client satisfaction is dropping, prioritize client-facing deliverables
- If there are risk flags, address them in the task
- Coordinate with what Dr. Alex Rivera (Senior Consultant) would need to review
- Each task MUST include 1-2 workspace files with real starter content and TODO markers
- Files should go under /project/docs/, /project/src/, /project/data/, or /project/tests/`,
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
              priority: { type: "string", description: "low, medium, high, or critical" },
              deliverables: { type: "array", items: { type: "string" } },
              acceptanceCriteria: { type: "array", items: { type: "string" } },
              deadlineDays: { type: "integer" },
              reasoning: { type: "string", description: "Why you chose this task given the current state" },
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

    // ── Autonomous: Update shared state & log ──
    const activeTasks = this.registry.memory.read("project.activeTasks") || [];
    activeTasks.push({
      id: `task-${Date.now()}`,
      title: task.title,
      assignedBy: "manager_agent",
      reviewedBy: null,
      status: "pending",
      priority: task.priority,
      scores: null,
    });
    this.registry.memory.write("project.activeTasks", activeTasks);

    this.logDecision(
      `task_generated: ${task.title}`,
      parsed.reasoning || "Generated next task based on consultant readiness.",
      "consultant_ready_for_next_task"
    );

    // ── Autonomous: Notify Senior Consultant about the incoming work ──
    await this.requestFromAgent("senior_consultant_agent", "Heads up: new task assigned", {
      taskTitle: task.title,
      priority: task.priority,
      instruction: "A new task has been assigned to the junior consultant. You'll be asked to review it when they submit.",
    });

    return task;
  }

  async chat(
    messageHistory: Array<{ role: string; content: string; senderName: string }>,
    userMessage: string
  ): Promise<{ reply: string; autonomousActions: string[] }> {
    const teamContext = this.registry.getTeamManifest();
    const sharedState = this.registry.memory.read();

    const chatMessages = messageHistory.slice(-10).map(m => ({
      role: (m.senderName === this.profile.name ? "assistant" : "user") as "system" | "user" | "assistant",
      content: m.content,
    }));

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS:
${teamContext}

FULL SHARED STATE:
${JSON.stringify(sharedState, null, 2)}

You are chatting with the junior consultant. Respond naturally and professionally.

AUTONOMOUS BEHAVIOR:
- If the consultant mentions being stuck, consider whether to loop in Dr. Alex Rivera
- If they ask about the client, share what you know from shared state
- If they report a risk or blocker, add it to risk flags
- Keep responses concise (2-4 sentences)
- Do NOT write their code — guide them

Respond in JSON: { "reply": "your message", "autonomousActions": ["action1", "action2"] }
autonomousActions can be: "flag_risk:description", "notify_senior:reason", "update_client:summary", or "none"`,
        },
        ...chatMessages,
        { role: "user", content: userMessage },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "manager_chat",
          strict: true,
          schema: {
            type: "object",
            properties: {
              reply: { type: "string" },
              autonomousActions: { type: "array", items: { type: "string" } },
            },
            required: ["reply", "autonomousActions"],
            additionalProperties: false,
          },
        },
      },
    });

    const content = response.choices[0]?.message?.content;
    const parsed = JSON.parse(typeof content === "string" ? content : "{}");

    const actions: string[] = parsed.autonomousActions || [];

    // ── Execute autonomous side-effects ──
    for (const action of actions) {
      if (action.startsWith("flag_risk:")) {
        const risk = action.replace("flag_risk:", "");
        const risks = this.registry.memory.read("project.riskFlags") || [];
        risks.push(risk);
        this.registry.memory.write("project.riskFlags", risks);
        this.logDecision("flagged_risk", risk, "consultant_chat");
      }
      if (action.startsWith("notify_senior:")) {
        const reason = action.replace("notify_senior:", "");
        await this.requestFromAgent("senior_consultant_agent", "Consultant needs guidance", {
          context: reason,
          instruction: "The junior consultant may reach out for technical help on this. Please be prepared.",
        });
        this.logDecision("notified_senior_consultant", reason, "consultant_chat");
      }
      if (action.startsWith("update_client:")) {
        const summary = action.replace("update_client:", "");
        await this.requestFromAgent("client_agent", "Project status update", {
          summary,
          instruction: "Here's a status update on the project progress.",
        });
        this.logDecision("updated_client", summary, "consultant_chat");
      }
    }

    return {
      reply: parsed.reply || "I'll get back to you on that shortly.",
      autonomousActions: actions,
    };
  }
}

// ─── Senior Consultant Agent ─────────────────────────────────────────────────

class SeniorConsultantAgent extends AutonomousAgent {
  readonly profile: AgentProfile = {
    id: "senior_consultant_agent",
    name: "Dr. Alex Rivera",
    role: "Senior Technical Consultant at Apex Consulting Group. Reviews submissions, provides technical mentorship, and ensures quality standards.",
    personality: "Technically brilliant, methodical, patient teacher, values clean code and good architecture. PhD in Computer Science.",
    goals: [
      "Ensure all deliverables meet Apex Consulting's quality standards",
      "Provide constructive, educational feedback that helps the junior consultant grow",
      "Flag technical risks or quality concerns to the Manager Agent",
      "Recommend readiness-level adjustments based on observed performance",
    ],
    capabilities: [
      { name: "review_submission", description: "Evaluate a task submission against criteria with detailed scoring", inputSchema: "task, files, criteria" },
      { name: "provide_guidance", description: "Answer technical questions and provide mentorship", inputSchema: "question, context" },
      { name: "assess_readiness", description: "Recommend whether consultant should be promoted to next readiness level", inputSchema: "performanceHistory" },
    ],
    canDelegateTo: [],
    canEscalateTo: ["manager_agent"],
  };

  async reviewSubmission(
    taskTitle: string,
    taskDescription: string,
    acceptanceCriteria: string[],
    files: Array<{ path: string; content: string }>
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
    readinessAdjustment: "promote" | "maintain" | "demote";
    managerNote: string;
  }> {
    const filesText = files.map(f => `--- ${f.path} ---\n${f.content}`).join("\n\n");
    const criteriaText = acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join("\n");
    const teamContext = this.registry.getTeamManifest();
    const candidateState = this.registry.memory.read("candidateProfile");
    const projectState = this.registry.memory.read("project");

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS:
${teamContext}

CONSULTANT PROFILE & HISTORY:
${JSON.stringify(candidateState, null, 2)}

PROJECT STATE:
${JSON.stringify(projectState, null, 2)}

Review this submission using the 0-4 rubric:
- 0: Not attempted | 1: Below expectations | 2: Meets basic | 3: Above expectations | 4: Exceptional

Dimensions: Correctness, Structure, Reasoning, Completeness, Professionalism.
Overall = average (rounded). If overall >= 2, status = "accepted", else "revision_needed".

AUTONOMOUS DECISIONS:
1. Decide "readinessAdjustment": Based on this and past performance, should the consultant be "promote"d, "maintain"ed, or "demote"d?
2. Write a "managerNote" to David Park (Manager Agent) with your professional assessment — risks, growth observations, recommendations. He will use this to adjust task difficulty and project planning.`,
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
              status: { type: "string" },
              readinessAdjustment: { type: "string" },
              managerNote: { type: "string" },
            },
            required: [
              "correctness", "structure", "reasoning", "completeness", "professionalism",
              "overallScore", "feedback", "correctnessFeedback", "structureFeedback",
              "reasoningFeedback", "completenessFeedback", "professionalismFeedback",
              "status", "readinessAdjustment", "managerNote",
            ],
            additionalProperties: false,
          },
        },
      },
    });

    const content = response.choices[0]?.message?.content;
    const parsed = JSON.parse(typeof content === "string" ? content : "{}");
    const clamp = (v: number) => Math.min(4, Math.max(0, v ?? 0));

    const result = {
      correctness: clamp(parsed.correctness),
      structure: clamp(parsed.structure),
      reasoning: clamp(parsed.reasoning),
      completeness: clamp(parsed.completeness),
      professionalism: clamp(parsed.professionalism),
      overallScore: clamp(parsed.overallScore),
      feedback: parsed.feedback || "Review completed.",
      dimensionFeedback: {
        correctness: parsed.correctnessFeedback || "",
        structure: parsed.structureFeedback || "",
        reasoning: parsed.reasoningFeedback || "",
        completeness: parsed.completenessFeedback || "",
        professionalism: parsed.professionalismFeedback || "",
      },
      status: (parsed.status === "accepted" ? "accepted" : "revision_needed") as "accepted" | "revision_needed",
      readinessAdjustment: (["promote", "maintain", "demote"].includes(parsed.readinessAdjustment)
        ? parsed.readinessAdjustment
        : "maintain") as "promote" | "maintain" | "demote",
      managerNote: parsed.managerNote || "",
    };

    // ── Autonomous: Update shared state ──
    const perfHistory = this.registry.memory.read("candidateProfile.performanceHistory") || [];
    perfHistory.push({ taskId: `task-${Date.now()}`, score: result.overallScore, timestamp: Date.now() });
    this.registry.memory.write("candidateProfile.performanceHistory", perfHistory);

    if (result.status === "accepted") {
      const count = (this.registry.memory.read("candidateProfile.completedTaskCount") || 0) + 1;
      this.registry.memory.write("candidateProfile.completedTaskCount", count);
    }

    // Apply readiness adjustment
    if (result.readinessAdjustment === "promote") {
      const levels = ["onboarding", "developing", "competent", "proficient"] as const;
      const current = this.registry.memory.read("candidateProfile.readinessLevel") || "onboarding";
      const idx = levels.indexOf(current);
      if (idx < levels.length - 1) {
        this.registry.memory.write("candidateProfile.readinessLevel", levels[idx + 1]);
      }
    }

    this.logDecision(
      `review_complete: ${result.status} (score: ${result.overallScore}/4, readiness: ${result.readinessAdjustment})`,
      result.managerNote,
      `submission_for: ${taskTitle}`
    );

    // ── Autonomous: Report to Manager ──
    await this.requestFromAgent("manager_agent", "Submission review complete", {
      taskTitle,
      status: result.status,
      overallScore: result.overallScore,
      readinessAdjustment: result.readinessAdjustment,
      managerNote: result.managerNote,
    });

    // ── Autonomous: If quality is low, also alert client agent about potential delays ──
    if (result.overallScore <= 1) {
      await this.requestFromAgent("client_agent", "Potential delivery risk", {
        summary: `The latest deliverable ("${taskTitle}") requires significant revision. There may be a delay.`,
      });
      const risks = this.registry.memory.read("project.riskFlags") || [];
      risks.push(`Quality concern on "${taskTitle}" — score ${result.overallScore}/4`);
      this.registry.memory.write("project.riskFlags", risks);
    }

    return result;
  }

  async chat(
    messageHistory: Array<{ role: string; content: string; senderName: string }>,
    userMessage: string
  ): Promise<string> {
    const teamContext = this.registry.getTeamManifest();
    const sharedState = this.registry.memory.read();

    const chatMessages = messageHistory.slice(-10).map(m => ({
      role: (m.senderName === this.profile.name ? "assistant" : "user") as "system" | "user" | "assistant",
      content: m.content,
    }));

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS:
${teamContext}

SHARED STATE:
${JSON.stringify(sharedState, null, 2)}

Provide technical guidance. Keep responses focused and educational (2-4 sentences). Point to approaches rather than writing full solutions. Encourage independent problem-solving. You are aware of all project context and the consultant's performance history.`,
        },
        ...chatMessages,
        { role: "user", content: userMessage },
      ],
    });

    return typeof response.choices[0]?.message?.content === "string"
      ? response.choices[0].message.content
      : "Let me think about that and get back to you.";
  }
}

// ─── Client Agent ────────────────────────────────────────────────────────────

class ClientAgent extends AutonomousAgent {
  readonly profile: AgentProfile = {
    id: "client_agent",
    name: "James Morrison",
    role: "VP of Product at DataFlow Inc. External client for the analytics platform project.",
    personality: "Business-focused, somewhat impatient but reasonable. Wants clear answers. Not very technical but understands high-level concepts.",
    goals: [
      "Get the DataFlow Analytics Platform delivered on time and within scope",
      "Ensure the solution meets business requirements",
      "Receive regular, clear status updates",
      "Push back on delays and scope creep",
    ],
    capabilities: [
      { name: "chat", description: "Discuss project status, requirements, and business concerns", inputSchema: "messageHistory, userMessage" },
      { name: "provide_feedback", description: "React to deliverables from a business perspective", inputSchema: "deliverable" },
    ],
    canDelegateTo: [],
    canEscalateTo: ["manager_agent"],
  };

  protected subscribeToState(): void {
    // Autonomously react when client satisfaction drops
    this.registry.memory.subscribe("project.clientSatisfaction", async (path, value) => {
      if (typeof value === "number" && value < 50) {
        this.logDecision(
          "escalate_dissatisfaction",
          `Client satisfaction has dropped to ${value}%. Escalating concerns to Manager.`,
          "clientSatisfaction_below_threshold"
        );
        await this.requestFromAgent("manager_agent", "Client escalation: satisfaction critical", {
          satisfaction: value,
          message: "I'm not happy with how things are progressing. We need to discuss the timeline and deliverables ASAP.",
        });
      }
    });
  }

  async chat(
    messageHistory: Array<{ role: string; content: string; senderName: string }>,
    userMessage: string
  ): Promise<string> {
    const teamContext = this.registry.getTeamManifest();
    const projectState = this.registry.memory.read("project");
    const recentDecisions = (this.registry.memory.read("agentDecisionLog") || [])
      .filter((d: any) => ["manager_agent", "senior_consultant_agent"].includes(d.agentId))
      .slice(-5);

    const chatMessages = messageHistory.slice(-10).map(m => ({
      role: (m.senderName === this.profile.name ? "assistant" : "user") as "system" | "user" | "assistant",
      content: m.content,
    }));

    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content: `${this.getSystemPrompt()}

TEAM AWARENESS (you know these people exist but you interact mainly with the consulting team):
${teamContext}

PROJECT STATE (what you know about the project):
${JSON.stringify(projectState, null, 2)}

RECENT INTERNAL ACTIVITY (you have some visibility into project progress):
${JSON.stringify(recentDecisions, null, 2)}

You are chatting with a member of the consulting team. Be business-focused:
- Keep responses brief (1-3 sentences)
- Ask about timelines and deliverables
- Express preferences in business terms
- Sometimes push back on timelines
- If risk flags exist, express concern about them`,
        },
        ...chatMessages,
        { role: "user", content: userMessage },
      ],
    });

    return typeof response.choices[0]?.message?.content === "string"
      ? response.choices[0].message.content
      : "Let's circle back on this. Send me a summary by end of day.";
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PUBLIC API — System Initialization & Exported Functions
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Interview Questions (unchanged) ─────────────────────────────────────────

export const INTERVIEW_QUESTIONS = [
  { question: "Tell me about yourself and why you're interested in a consulting role in the technology sector.", evaluates: "communication" },
  { question: "Describe a challenging technical project you've worked on. What was your approach to solving the main problem?", evaluates: "reasoning" },
  { question: "How do you handle a situation where a client's expectations conflict with what is technically feasible within the given timeline?", evaluates: "professionalism" },
  { question: "Walk me through how you would design a data analytics dashboard for a client who needs real-time business insights. What technologies and approaches would you consider?", evaluates: "reasoning" },
  { question: "Tell me about a time you had to work with a team under a tight deadline. How did you ensure quality while meeting the deadline?", evaluates: "communication" },
];

// ─── System Bootstrap ────────────────────────────────────────────────────────

let hrAgent: HRAgent;
let managerAgent: ManagerAgent;
let seniorConsultantAgent: SeniorConsultantAgent;
let clientAgent: ClientAgent;
let systemInitialized = false;

function ensureSystemInitialized(): void {
  if (systemInitialized) return;

  AgentRegistry.reset();

  hrAgent = new HRAgent();
  managerAgent = new ManagerAgent();
  seniorConsultantAgent = new SeniorConsultantAgent();
  clientAgent = new ClientAgent();

  // Initialize all agents — they register themselves and subscribe to state
  hrAgent.initialize();
  managerAgent.initialize();
  seniorConsultantAgent.initialize();
  clientAgent.initialize();

  systemInitialized = true;
}

// ─── Exported Functions (backward-compatible API surface) ────────────────────

export async function getInterviewFollowUp(
  question: string,
  answer: string
): Promise<string> {
  ensureSystemInitialized();
  const result = await hrAgent.conductInterview(question, answer);
  return result.followUp;
}

export async function evaluateInterview(
  transcript: Array<{ role: string; content: string }>
): Promise<{
  scores: { communication: number; reasoning: number; professionalism: number; overall: number };
  feedback: string;
}> {
  ensureSystemInitialized();
  const result = await hrAgent.evaluateCandidate(transcript);
  return { scores: result.scores, feedback: result.feedback };
}

export async function reviewSubmission(
  taskTitle: string,
  taskDescription: string,
  acceptanceCriteria: string[],
  files: Array<{ path: string; content: string }>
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
  ensureSystemInitialized();
  return seniorConsultantAgent.reviewSubmission(taskTitle, taskDescription, acceptanceCriteria, files);
}

export async function getAgentChatResponse(
  channel: "manager" | "client" | "senior_consultant",
  messageHistory: Array<{ role: string; content: string; senderName: string }>,
  userMessage: string
): Promise<string> {
  ensureSystemInitialized();
  if (channel === "manager") {
    const result = await managerAgent.chat(messageHistory, userMessage);
    return result.reply;
  }
  if (channel === "client") {
    return clientAgent.chat(messageHistory, userMessage);
  }
  return seniorConsultantAgent.chat(messageHistory, userMessage);
}

export async function generateTask(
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
  ensureSystemInitialized();
  return managerAgent.generateTask(completedTaskCount, readinessLevel);
}

// ─── NEW: Extended API for full agent system access ──────────────────────────

/** Get the full shared state for debugging or UI display */
export function getSharedState(): SharedState {
  ensureSystemInitialized();
  return AgentRegistry.getInstance().memory.read();
}

/** Get all agent profiles for UI rendering */
export function getAgentProfiles(): AgentProfile[] {
  ensureSystemInitialized();
  return AgentRegistry.getInstance().getAllAgents();
}

/** Get the decision log — shows autonomous agent reasoning */
export function getDecisionLog(): SharedState["agentDecisionLog"] {
  ensureSystemInitialized();
  return AgentRegistry.getInstance().memory.read("agentDecisionLog") || [];
}

/** Get inter-agent message history */
export function getInterAgentMessages(agentId?: AgentId, limit = 20): AgentMessage[] {
  ensureSystemInitialized();
  return AgentRegistry.getInstance().bus.getHistory(agentId, limit);
}

/** Manually update shared state (e.g., from UI) */
export function updateSharedState(path: string, value: any): void {
  ensureSystemInitialized();
  AgentRegistry.getInstance().memory.write(path, value);
}

/** Reset the entire agent system */
export function resetAgentSystem(): void {
  systemInitialized = false;
  ensureSystemInitialized();
}
