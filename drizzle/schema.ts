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
  managerName: varchar("managerName", { length: 255 }).default("Sarah Chen").notNull(),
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
  status: mysqlEnum("status", ["pending", "in_progress", "submitted", "under_review", "revision_needed", "completed"]).default("pending").notNull(),
  deliverables: json("deliverables").$type<string[]>(),
  acceptanceCriteria: json("acceptanceCriteria").$type<string[]>(),
  linkedFiles: json("linkedFiles").$type<string[]>(),
  deadlineAt: timestamp("deadlineAt"),
  assignedBy: varchar("assignedBy", { length: 255 }).default("Sarah Chen").notNull(),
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
