import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, json, boolean } from "drizzle-orm/mysql-core";

// ─── Users ───
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── Student Profiles ───
export const studentProfiles = mysqlTable("student_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  companyName: varchar("companyName", { length: 255 }).default("Apex Consulting Group").notNull(),
  roleName: varchar("roleName", { length: 255 }).default("Junior Consultant").notNull(),
  track: varchar("track", { length: 64 }).default("Computer Science").notNull(),
  managerName: varchar("managerName", { length: 255 }).default("David Park").notNull(),
  clientProject: varchar("clientProject", { length: 255 }).default("DataFlow Analytics Platform").notNull(),
  readinessLevel: mysqlEnum("readinessLevel", ["not_ready", "intern_ready", "coop_ready"]).default("not_ready").notNull(),
  interviewCompleted: boolean("interviewCompleted").default(false).notNull(),
  onboardingCompleted: boolean("onboardingCompleted").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type StudentProfile = typeof studentProfiles.$inferSelect;
export type InsertStudentProfile = typeof studentProfiles.$inferInsert;

// ─── Interviews ───
export const interviews = mysqlTable("interviews", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  status: mysqlEnum("status", ["in_progress", "completed"]).default("in_progress").notNull(),
  currentQuestionIndex: int("currentQuestionIndex").default(0).notNull(),
  transcript: json("transcript").$type<Array<{ role: string; content: string; timestamp: number }>>(),
  scores: json("scores").$type<{ communication: number; reasoning: number; professionalism: number; overall: number } | null>(),
  feedback: text("feedback"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  completedAt: timestamp("completedAt"),
});

export type Interview = typeof interviews.$inferSelect;
export type InsertInterview = typeof interviews.$inferInsert;

// ─── Tasks ───
export const tasks = mysqlTable("tasks", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 500 }).notNull(),
  description: text("description").notNull(),
  priority: mysqlEnum("priority", ["low", "medium", "high", "critical"]).default("medium").notNull(),
  status: mysqlEnum("status", ["pending", "in_progress", "submitted", "under_review", "revision_needed", "completed", "overdue"]).default("pending").notNull(),
  deliverables: json("deliverables").$type<string[]>(),
  acceptanceCriteria: json("acceptanceCriteria").$type<string[]>(),
  linkedFiles: json("linkedFiles").$type<string[]>(),
  deadlineAt: timestamp("deadlineAt"),
  assignedBy: varchar("assignedBy", { length: 255 }).default("David Park").notNull(),
  orderIndex: int("orderIndex").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  completedAt: timestamp("completedAt"),
});

export type Task = typeof tasks.$inferSelect;
export type InsertTask = typeof tasks.$inferInsert;

// ─── Workspace Files ───
export const workspaceFiles = mysqlTable("workspace_files", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  path: varchar("path", { length: 1000 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  isDirectory: boolean("isDirectory").default(false).notNull(),
  content: text("content"),
  mimeType: varchar("mimeType", { length: 128 }).default("text/plain"),
  parentPath: varchar("parentPath", { length: 1000 }).default("/").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type WorkspaceFile = typeof workspaceFiles.$inferSelect;
export type InsertWorkspaceFile = typeof workspaceFiles.$inferInsert;

// ─── Submissions ───
export const submissions = mysqlTable("submissions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  taskId: int("taskId").notNull(),
  status: mysqlEnum("status", ["pending_review", "reviewed", "revision_needed", "accepted"]).default("pending_review").notNull(),
  snapshotFiles: json("snapshotFiles").$type<Array<{ path: string; content: string }>>(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
});

export type Submission = typeof submissions.$inferSelect;
export type InsertSubmission = typeof submissions.$inferInsert;

// ─── Evaluations (Rubric-Based) ───
export const evaluations = mysqlTable("evaluations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  submissionId: int("submissionId").notNull(),
  taskId: int("taskId").notNull(),
  correctness: int("correctness").default(0).notNull(),
  structure: int("structure").default(0).notNull(),
  reasoning: int("reasoning").default(0).notNull(),
  completeness: int("completeness").default(0).notNull(),
  professionalism: int("professionalism").default(0).notNull(),
  overallScore: int("overallScore").default(0).notNull(),
  feedback: text("feedback"),
  dimensionFeedback: json("dimensionFeedback").$type<Record<string, string>>(),
  reviewerAgent: varchar("reviewerAgent", { length: 255 }).default("Senior Consultant").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Evaluation = typeof evaluations.$inferSelect;
export type InsertEvaluation = typeof evaluations.$inferInsert;

// ─── Messages ───
export const messages = mysqlTable("messages", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  channel: mysqlEnum("channel", ["manager", "client", "senior_consultant", "system"]).default("manager").notNull(),
  senderName: varchar("senderName", { length: 255 }).notNull(),
  senderRole: varchar("senderRole", { length: 128 }).notNull(),
  isFromUser: boolean("isFromUser").default(false).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Message = typeof messages.$inferSelect;
export type InsertMessage = typeof messages.$inferInsert;

// ─── Agent Events (Event-Driven Orchestrator) ───
export const agentEvents = mysqlTable("agent_events", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  eventType: varchar("eventType", { length: 128 }).notNull(), // InterviewCompleted, SubmissionCreated, DeadlineMissed, EscalationTriggered, ReviewCompleted, StudentQuestion
  payload: json("payload").$type<Record<string, any>>(),
  sourceAction: varchar("sourceAction", { length: 255 }), // what triggered this event (e.g. "submissions.submit", "interview.submitAnswer")
  status: mysqlEnum("status", ["pending", "processing", "completed", "failed"]).default("pending").notNull(),
  error: text("error"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  completedAt: timestamp("completedAt"),
});

export type AgentEvent = typeof agentEvents.$inferSelect;
export type InsertAgentEvent = typeof agentEvents.$inferInsert;

// ─── Agent Actions (Audit Trail) ───
export const agentActions = mysqlTable("agent_actions", {
  id: int("id").autoincrement().primaryKey(),
  eventId: int("eventId").notNull(), // FK to agent_events
  userId: int("userId").notNull(),
  agentName: varchar("agentName", { length: 128 }).notNull(), // hr_agent, reviewer_agent, manager_agent, policy_agent, client_agent
  actionType: varchar("actionType", { length: 128 }).notNull(), // CREATE_PROFILE, ACCEPT_SUBMISSION, REQUEST_REVISION, ESCALATE_TO_MANAGER, CREATE_TASK, UPDATE_TASK_STATUS, UPDATE_READINESS_LEVEL, SEND_MESSAGE, EMIT_WARNING
  payload: json("payload").$type<Record<string, any>>(),
  reasoningSummary: text("reasoningSummary"),
  deterministic: boolean("deterministic").default(false).notNull(), // true if action was from runtime rules, not LLM
  status: mysqlEnum("status", ["pending", "executed", "failed"]).default("pending").notNull(),
  error: text("error"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  executedAt: timestamp("executedAt"),
});

export type AgentAction = typeof agentActions.$inferSelect;
export type InsertAgentAction = typeof agentActions.$inferInsert;

// ─── Assessments (Pre/Post Simulation) ───
export const assessments = mysqlTable("assessments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: mysqlEnum("type", ["pre", "post"]).notNull(),
  // Self-efficacy scales (1-7 Likert)
  technicalConfidence: int("technicalConfidence").notNull(), // "I can write working code to solve a given problem"
  debuggingConfidence: int("debuggingConfidence").notNull(), // "I can identify and fix bugs in code"
  architectureConfidence: int("architectureConfidence").notNull(), // "I can design a well-structured software solution"
  communicationConfidence: int("communicationConfidence").notNull(), // "I can explain technical decisions to non-technical stakeholders"
  deadlineConfidence: int("deadlineConfidence").notNull(), // "I can manage my time and meet deadlines"
  feedbackConfidence: int("feedbackConfidence").notNull(), // "I can incorporate feedback to improve my work"
  teamworkConfidence: int("teamworkConfidence").notNull(), // "I can collaborate effectively in a professional team"
  // Professional readiness (1-7 Likert)
  workplaceReadiness: int("workplaceReadiness").notNull(), // "I feel ready to work in a professional software team"
  interviewReadiness: int("interviewReadiness").notNull(), // "I feel prepared for technical interviews"
  coopReadiness: int("coopReadiness").notNull(), // "I feel ready for a co-op/internship placement"
  // Open-ended responses
  biggestStrength: text("biggestStrength"), // "What do you consider your biggest technical strength?"
  biggestWeakness: text("biggestWeakness"), // "What area do you most want to improve?"
  expectations: text("expectations"), // Pre: "What do you hope to learn?" / Post: "What did you learn?"
  // Post-only fields
  simulationRealism: int("simulationRealism"), // Post only: "How realistic was the simulation?" (1-7)
  agentHelpfulness: int("agentHelpfulness"), // Post only: "How helpful was the AI feedback?" (1-7)
  wouldRecommend: int("wouldRecommend"), // Post only: NPS-style (1-10)
  mostValuableAspect: text("mostValuableAspect"), // Post only: "What was the most valuable part?"
  suggestedImprovement: text("suggestedImprovement"), // Post only: "What would you improve?"
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Assessment = typeof assessments.$inferSelect;
export type InsertAssessment = typeof assessments.$inferInsert;

// ─── Reflections (After Each Task Cycle) ───
export const reflections = mysqlTable("reflections", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  taskId: int("taskId"),
  submissionId: int("submissionId"),
  // Structured reflection (Gibbs' Reflective Cycle adapted)
  whatHappened: text("whatHappened").notNull(), // Description: "What did you work on?"
  whatWentWell: text("whatWentWell").notNull(), // Feelings/Evaluation: "What went well?"
  whatWasChallenging: text("whatWasChallenging").notNull(), // Analysis: "What was challenging?"
  whatWouldChange: text("whatWouldChange").notNull(), // Conclusion: "What would you do differently?"
  actionPlan: text("actionPlan").notNull(), // Action Plan: "What specific steps will you take next?"
  // Self-assessment scores (1-5)
  selfScoreEffort: int("selfScoreEffort").notNull(), // "How much effort did you put in?"
  selfScoreQuality: int("selfScoreQuality").notNull(), // "How would you rate the quality of your work?"
  selfScoreLearning: int("selfScoreLearning").notNull(), // "How much did you learn from this task?"
  // Metacognitive indicators
  timeSpentMinutes: int("timeSpentMinutes"), // Self-reported time spent
  difficultyRating: int("difficultyRating"), // 1-5 perceived difficulty
  helpSeeking: mysqlEnum("helpSeeking", ["none", "agent_only", "external", "both"]).default("none").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Reflection = typeof reflections.$inferSelect;
export type InsertReflection = typeof reflections.$inferInsert;

// ─── Learning Snapshots (Periodic KPI Captures) ───
export const learningSnapshots = mysqlTable("learning_snapshots", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  // Captured after each completed task cycle
  taskNumber: int("taskNumber").notNull(), // Sequential task number (1, 2, 3...)
  taskId: int("taskId"),
  // Performance KPIs
  overallScore: int("overallScore").notNull(), // From evaluation
  correctnessScore: int("correctnessScore").notNull(),
  structureScore: int("structureScore").notNull(),
  reasoningScore: int("reasoningScore").notNull(),
  completenessScore: int("completenessScore").notNull(),
  professionalismScore: int("professionalismScore").notNull(),
  // Efficiency KPIs
  revisionCount: int("revisionCount").default(0).notNull(), // How many revisions before acceptance
  timeToCompletionMinutes: int("timeToCompletionMinutes"), // Time from task assignment to acceptance
  deadlineMet: boolean("deadlineMet").default(true).notNull(), // Did they meet the deadline?
  // Autonomy KPIs
  agentInteractionCount: int("agentInteractionCount").default(0).notNull(), // Messages sent to agents
  escalationCount: int("escalationCount").default(0).notNull(), // Times work was escalated
  helpRequestCount: int("helpRequestCount").default(0).notNull(), // Times student asked for help
  // Readiness level at this point
  readinessLevel: varchar("readinessLevel", { length: 64 }).notNull(),
  // Cumulative metrics
  cumulativeAvgScore: int("cumulativeAvgScore").notNull(), // Running average (x100 for precision)
  scoreGrowthDelta: int("scoreGrowthDelta").default(0).notNull(), // Change from previous snapshot (x100)
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type LearningSnapshot = typeof learningSnapshots.$inferSelect;
export type InsertLearningSnapshot = typeof learningSnapshots.$inferInsert;

// ─── Agent Workflows (Self-Directed Planning) ───
export const agentWorkflows = mysqlTable("agent_workflows", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  createdByAgent: varchar("createdByAgent", { length: 128 }).notNull(), // which agent created this workflow
  name: varchar("name", { length: 500 }).notNull(), // e.g. "Data Pipeline Mastery Path"
  description: text("description").notNull(),
  objective: text("objective").notNull(), // what this workflow aims to achieve
  steps: json("steps").$type<Array<{
    order: number;
    title: string;
    description: string;
    skillTargeted: string;
    estimatedDays: number;
    completionCriteria: string;
    status: "pending" | "active" | "completed" | "skipped";
  }>>().notNull(),
  triggerCondition: text("triggerCondition"), // when should this workflow activate (e.g. "student scores below 2 on correctness twice")
  status: mysqlEnum("status", ["proposed", "active", "completed", "retired"]).default("proposed").notNull(),
  reasoning: text("reasoning").notNull(), // why the agent created this workflow
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type AgentWorkflow = typeof agentWorkflows.$inferSelect;
export type InsertAgentWorkflow = typeof agentWorkflows.$inferInsert;

// ─── Agent Goals (Dynamic Goal Generation) ───
export const agentGoals = mysqlTable("agent_goals", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  createdByAgent: varchar("createdByAgent", { length: 128 }).notNull(),
  title: varchar("title", { length: 500 }).notNull(), // e.g. "Improve correctness score to 3+"
  description: text("description").notNull(),
  targetMetric: varchar("targetMetric", { length: 128 }).notNull(), // e.g. "correctness", "revisionCount", "timeToCompletion"
  currentValue: int("currentValue").notNull(), // baseline when goal was set
  targetValue: int("targetValue").notNull(), // what the agent wants the student to reach
  deadline: timestamp("deadline"), // optional deadline for the goal
  priority: mysqlEnum("priority", ["low", "medium", "high", "critical"]).default("medium").notNull(),
  status: mysqlEnum("status", ["active", "achieved", "failed", "retired"]).default("active").notNull(),
  reasoning: text("reasoning").notNull(), // why the agent set this goal
  progressNotes: json("progressNotes").$type<Array<{ timestamp: string; note: string; value: number }>>(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  achievedAt: timestamp("achievedAt"),
});

export type AgentGoal = typeof agentGoals.$inferSelect;
export type InsertAgentGoal = typeof agentGoals.$inferInsert;

// ─── Agent Rules (Dynamic Rule Definition) ───
export const agentRules = mysqlTable("agent_rules", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"), // null = global rule, non-null = student-specific
  createdByAgent: varchar("createdByAgent", { length: 128 }).notNull(),
  name: varchar("name", { length: 500 }).notNull(), // e.g. "Strict code review for data tasks"
  description: text("description").notNull(),
  ruleType: mysqlEnum("ruleType", ["evaluation_criteria", "workflow_trigger", "escalation_condition", "routing_override"]).notNull(),
  condition: text("condition").notNull(), // natural language condition: "When student submits a data pipeline task"
  action: text("action").notNull(), // natural language action: "Apply extra scrutiny to error handling"
  priority: int("priority").default(0).notNull(), // higher = evaluated first
  status: mysqlEnum("status", ["active", "retired", "overridden"]).default("active").notNull(),
  reasoning: text("reasoning").notNull(), // why the agent created this rule
  appliedCount: int("appliedCount").default(0).notNull(), // how many times this rule has been applied
  lastAppliedAt: timestamp("lastAppliedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type AgentRule = typeof agentRules.$inferSelect;
export type InsertAgentRule = typeof agentRules.$inferInsert;

// ─── Policy Overrides (Agent Consensus Override) ───
export const policyOverrides = mysqlTable("policy_overrides", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  eventId: int("eventId").notNull(), // FK to agent_events
  overriddenRule: varchar("overriddenRule", { length: 255 }).notNull(), // which safety guardrail was overridden
  originalAction: text("originalAction").notNull(), // what the guardrail would have done
  overrideAction: text("overrideAction").notNull(), // what the agents decided instead
  votingAgents: json("votingAgents").$type<Array<{ agentName: string; vote: "override" | "uphold"; reasoning: string }>>().notNull(),
  consensusReached: boolean("consensusReached").default(false).notNull(),
  reasoning: text("reasoning").notNull(), // summary of why override was granted/denied
  status: mysqlEnum("status", ["proposed", "approved", "denied"]).default("proposed").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PolicyOverride = typeof policyOverrides.$inferSelect;
export type InsertPolicyOverride = typeof policyOverrides.$inferInsert;
