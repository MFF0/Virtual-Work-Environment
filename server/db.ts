import { eq, and, desc, asc, lt, notInArray, isNull, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser, users,
  studentProfiles, InsertStudentProfile,
  interviews, InsertInterview,
  tasks, InsertTask,
  workspaceFiles, InsertWorkspaceFile,
  submissions, InsertSubmission,
  evaluations, InsertEvaluation,
  messages, InsertMessage,
  agentEvents, InsertAgentEvent,
  agentActions, InsertAgentAction,
  assessments, InsertAssessment,
  reflections, InsertReflection,
  learningSnapshots, InsertLearningSnapshot,
  agentWorkflows, InsertAgentWorkflow,
  agentGoals, InsertAgentGoal,
  agentRules, InsertAgentRule,
  policyOverrides, InsertPolicyOverride,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── Users ───
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = 'admin'; updateSet.role = 'admin'; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Student Profiles ───
export async function getOrCreateProfile(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const existing = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)).limit(1);
  if (existing.length > 0) return existing[0];
  await db.insert(studentProfiles).values({ userId });
  const created = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)).limit(1);
  return created[0] ?? null;
}

export async function updateProfile(userId: number, data: Partial<InsertStudentProfile>) {
  const db = await getDb();
  if (!db) return;
  await db.update(studentProfiles).set(data).where(eq(studentProfiles.userId, userId));
}

// ─── Interviews ───
export async function createInterview(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(interviews).values({ userId, transcript: JSON.stringify([]) as any });
  const id = result[0].insertId;
  const rows = await db.select().from(interviews).where(eq(interviews.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getInterview(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(interviews).where(eq(interviews.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getLatestInterview(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(interviews).where(eq(interviews.userId, userId)).orderBy(desc(interviews.createdAt)).limit(1);
  return rows[0] ?? null;
}

export async function updateInterview(id: number, data: Partial<InsertInterview>) {
  const db = await getDb();
  if (!db) return;
  const updateData: Record<string, unknown> = {};
  if (data.status !== undefined) updateData.status = data.status;
  if (data.currentQuestionIndex !== undefined) updateData.currentQuestionIndex = data.currentQuestionIndex;
  if (data.transcript !== undefined) updateData.transcript = JSON.stringify(data.transcript);
  if (data.scores !== undefined) updateData.scores = JSON.stringify(data.scores);
  if (data.feedback !== undefined) updateData.feedback = data.feedback;
  if (data.completedAt !== undefined) updateData.completedAt = data.completedAt;
  await db.update(interviews).set(updateData).where(eq(interviews.id, id));
}

// ─── Tasks ───
export async function getUserTasks(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.orderIndex));
}

export async function getTask(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function createTask(data: InsertTask) {
  const db = await getDb();
  if (!db) return null;
  const insertData: Record<string, unknown> = { ...data };
  if (data.deliverables) insertData.deliverables = JSON.stringify(data.deliverables);
  if (data.acceptanceCriteria) insertData.acceptanceCriteria = JSON.stringify(data.acceptanceCriteria);
  if (data.linkedFiles) insertData.linkedFiles = JSON.stringify(data.linkedFiles);
  const result = await db.insert(tasks).values(insertData as any);
  const id = result[0].insertId;
  return getTask(id);
}

export async function updateTask(id: number, data: Partial<InsertTask>) {
  const db = await getDb();
  if (!db) return;
  const updateData: Record<string, unknown> = {};
  if (data.status !== undefined) updateData.status = data.status;
  if (data.title !== undefined) updateData.title = data.title;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.priority !== undefined) updateData.priority = data.priority;
  if (data.completedAt !== undefined) updateData.completedAt = data.completedAt;
  if (data.deliverables !== undefined) updateData.deliverables = JSON.stringify(data.deliverables);
  if (data.acceptanceCriteria !== undefined) updateData.acceptanceCriteria = JSON.stringify(data.acceptanceCriteria);
  if (data.linkedFiles !== undefined) updateData.linkedFiles = JSON.stringify(data.linkedFiles);
  await db.update(tasks).set(updateData).where(eq(tasks.id, id));
}

// ─── Workspace Files ───
export async function getUserFiles(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(workspaceFiles).where(eq(workspaceFiles.userId, userId)).orderBy(asc(workspaceFiles.path));
}

export async function getFile(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(workspaceFiles).where(eq(workspaceFiles.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getFileByPath(userId: number, path: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(workspaceFiles).where(and(eq(workspaceFiles.userId, userId), eq(workspaceFiles.path, path))).limit(1);
  return rows[0] ?? null;
}

export async function getFilesByPaths(userId: number, paths: string[]) {
  const db = await getDb();
  if (!db) return [];
  const allFiles = await db.select().from(workspaceFiles).where(eq(workspaceFiles.userId, userId));
  return allFiles.filter(f => paths.includes(f.path));
}

export async function createFile(data: InsertWorkspaceFile) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(workspaceFiles).values(data);
  return getFile(result[0].insertId);
}

export async function updateFile(id: number, data: Partial<InsertWorkspaceFile>) {
  const db = await getDb();
  if (!db) return;
  await db.update(workspaceFiles).set(data).where(eq(workspaceFiles.id, id));
}

export async function deleteFile(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(workspaceFiles).where(eq(workspaceFiles.id, id));
}

// ─── Submissions ───
export async function createSubmission(data: InsertSubmission) {
  const db = await getDb();
  if (!db) return null;
  const insertData: Record<string, unknown> = { ...data };
  if (data.snapshotFiles) insertData.snapshotFiles = JSON.stringify(data.snapshotFiles);
  const result = await db.insert(submissions).values(insertData as any);
  const rows = await db.select().from(submissions).where(eq(submissions.id, result[0].insertId)).limit(1);
  return rows[0] ?? null;
}

export async function getSubmission(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getTaskSubmissions(taskId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(submissions).where(eq(submissions.taskId, taskId)).orderBy(desc(submissions.createdAt));
}

export async function updateSubmission(id: number, data: Partial<InsertSubmission>) {
  const db = await getDb();
  if (!db) return;
  const updateData: Record<string, unknown> = {};
  if (data.status !== undefined) updateData.status = data.status;
  if (data.notes !== undefined) updateData.notes = data.notes;
  if (data.reviewedAt !== undefined) updateData.reviewedAt = data.reviewedAt;
  await db.update(submissions).set(updateData).where(eq(submissions.id, id));
}

// ─── Evaluations ───
export async function createEvaluation(data: InsertEvaluation) {
  const db = await getDb();
  if (!db) return null;
  const insertData: Record<string, unknown> = { ...data };
  if (data.dimensionFeedback) insertData.dimensionFeedback = JSON.stringify(data.dimensionFeedback);
  const result = await db.insert(evaluations).values(insertData as any);
  const rows = await db.select().from(evaluations).where(eq(evaluations.id, result[0].insertId)).limit(1);
  return rows[0] ?? null;
}

export async function getUserEvaluations(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(evaluations).where(eq(evaluations.userId, userId)).orderBy(desc(evaluations.createdAt));
}

export async function getSubmissionEvaluation(submissionId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(evaluations).where(eq(evaluations.submissionId, submissionId)).limit(1);
  return rows[0] ?? null;
}

// ─── Messages ───
export async function getChannelMessages(userId: number, channel: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(messages).where(and(eq(messages.userId, userId), eq(messages.channel, channel as any))).orderBy(asc(messages.createdAt));
}

export async function createMessage(data: InsertMessage) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(messages).values(data);
  const rows = await db.select().from(messages).where(eq(messages.id, result[0].insertId)).limit(1);
  return rows[0] ?? null;
}

export async function getRecentMessages(userId: number, limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(messages).where(eq(messages.userId, userId)).orderBy(desc(messages.createdAt)).limit(limit);
}

// ═══════════════════════════════════════════════════════════════
// SEED: Workspace Files — Real, substantial content
// ═══════════════════════════════════════════════════════════════
export async function seedWorkspaceFiles(userId: number) {
  const db = await getDb();
  if (!db) return;

  const existingFiles = await getUserFiles(userId);
  if (existingFiles.length > 0) return;

  const defaultFiles: InsertWorkspaceFile[] = [
    // ── Directories ──
    { userId, path: "/project", name: "project", isDirectory: true, parentPath: "/" },
    { userId, path: "/project/docs", name: "docs", isDirectory: true, parentPath: "/project" },
    { userId, path: "/project/src", name: "src", isDirectory: true, parentPath: "/project" },
    { userId, path: "/project/data", name: "data", isDirectory: true, parentPath: "/project" },
    { userId, path: "/project/tests", name: "tests", isDirectory: true, parentPath: "/project" },

    // ── /project/docs/requirements.md — Complete reference doc ──
    {
      userId,
      path: "/project/docs/requirements.md",
      name: "requirements.md",
      isDirectory: false,
      parentPath: "/project/docs",
      content: `# DataFlow Analytics Platform — Requirements Document

## 1. Project Overview

Apex Consulting Group has been engaged by DataFlow Inc. to design and build a real-time analytics dashboard platform. The platform will ingest data from multiple sources (CSV uploads, REST APIs, and database connectors), process it through a transformation pipeline, and present interactive visualizations to business stakeholders.

**Client:** DataFlow Inc. (VP of Product: James Morrison)
**Timeline:** 9 weeks total (Design → Development → Testing → Deployment)
**Budget:** $450,000

## 2. Functional Requirements

### FR-1: Data Ingestion Module
- Accept CSV and JSON file uploads (max 50 MB per file)
- Validate schema and data types before processing
- Support scheduled API polling from external REST endpoints
- Log all ingestion events with timestamps and row counts

### FR-2: Data Transformation Pipeline
- Clean incoming data: handle nulls, duplicates, type coercion
- Support user-defined transformation rules (filter, aggregate, join)
- Maintain an audit trail of all transformations applied
- Process batches within 30 seconds for files under 10 MB

### FR-3: Dashboard & Visualization
- Users can create custom dashboard layouts (drag-and-drop grid)
- Widget types: line chart, bar chart, pie chart, KPI card, data table, scatter plot
- Each dashboard supports up to 12 widgets
- Dashboards refresh automatically every 60 seconds
- Export dashboards as PDF reports

### FR-4: User Management & Access Control
- Role-based access: Admin, Analyst, Viewer
- Admins can create/delete users and assign roles
- Analysts can create dashboards and upload data
- Viewers can only view shared dashboards
- SSO integration with corporate identity provider (SAML 2.0)

### FR-5: Alerting & Notifications
- Users can set threshold-based alerts on any KPI
- Alerts delivered via email and in-app notification
- Alert history maintained for 90 days

## 3. Non-Functional Requirements

| Requirement | Target |
|---|---|
| Dashboard render time | < 2 seconds |
| API response time (p95) | < 500 ms |
| Uptime SLA | 99.9% |
| Data encryption | AES-256 at rest, TLS 1.3 in transit |
| Concurrent users | Up to 500 |
| Data retention | 2 years |
| Backup frequency | Daily with 30-day retention |

## 4. Technical Constraints
- Must deploy on AWS (client's existing infrastructure)
- Must integrate with client's existing PostgreSQL data warehouse
- Frontend must support Chrome, Firefox, Safari (latest 2 versions)
- Backend API must be RESTful with OpenAPI 3.0 documentation

## 5. Acceptance Criteria
- All functional requirements pass integration testing
- Performance benchmarks met under load testing (500 concurrent users)
- Security audit passes with no critical or high vulnerabilities
- User acceptance testing signed off by client stakeholders
`,
    },

    // ── /project/docs/design.md — Incomplete, student must fill in ──
    {
      userId,
      path: "/project/docs/design.md",
      name: "design.md",
      isDirectory: false,
      parentPath: "/project/docs",
      content: `# System Design Document — DataFlow Analytics Platform

## 1. Architecture Overview

<!-- 
TASK: Complete this section. Describe the overall system architecture.
Include: architectural pattern (e.g., microservices, monolith, serverless),
key components, and how they communicate.
-->

[YOUR ARCHITECTURE DESCRIPTION HERE]


## 2. Technology Stack

<!-- 
TASK: Choose and justify each technology. Consider the requirements:
- AWS deployment, PostgreSQL integration, 500 concurrent users, <2s render time
-->

| Layer | Technology | Justification |
|---|---|---|
| Frontend | [CHOOSE] | [WHY] |
| Backend API | [CHOOSE] | [WHY] |
| Database | PostgreSQL (existing) | Client requirement |
| Caching | [CHOOSE] | [WHY] |
| Message Queue | [CHOOSE] | [WHY] |
| File Storage | [CHOOSE] | [WHY] |
| Deployment | AWS (required) | Client constraint |


## 3. Component Design

### 3.1 Data Ingestion Service

<!-- 
TASK: Design the ingestion service. Address:
- How files are uploaded and validated
- How API polling is scheduled
- Error handling and retry logic
- How ingestion events are logged
-->

[YOUR DESIGN HERE]


### 3.2 Transformation Pipeline

<!-- 
TASK: Design the data transformation pipeline. Address:
- How transformation rules are defined and stored
- Processing flow from raw data to clean data
- How the audit trail is maintained
- Performance optimization for the 30-second SLA
-->

[YOUR DESIGN HERE]


### 3.3 Dashboard Rendering Engine

<!-- 
TASK: Design the dashboard system. Address:
- How dashboard layouts are stored and loaded
- Widget rendering strategy (client-side vs server-side)
- Real-time refresh mechanism
- PDF export approach
-->

[YOUR DESIGN HERE]


## 4. Data Model

<!-- 
TASK: Define the key database tables/entities. Include:
- Table name, columns, types, and relationships
- At minimum: users, dashboards, widgets, data_sources, ingestion_logs, alerts
-->

[YOUR DATA MODEL HERE]


## 5. API Design

<!-- 
TASK: Define the main API endpoints. For each, specify:
- HTTP method, path, request/response format
- Authentication requirements
- At minimum cover: auth, data upload, dashboard CRUD, widget data
-->

[YOUR API ENDPOINTS HERE]


## 6. Security Architecture

<!-- 
TASK: Describe the security design. Address:
- Authentication flow (SSO/SAML integration)
- Authorization (RBAC implementation)
- Data encryption strategy
- API security (rate limiting, input validation)
-->

[YOUR SECURITY DESIGN HERE]


## 7. Deployment & Infrastructure

<!-- 
TASK: Describe the AWS deployment architecture. Address:
- Which AWS services will be used and why
- CI/CD pipeline design
- Monitoring and logging strategy
- Scaling approach for 500 concurrent users
-->

[YOUR DEPLOYMENT DESIGN HERE]
`,
    },

    // ── /project/data/sample_sales.csv — Real data for analysis task ──
    {
      userId,
      path: "/project/data/sample_sales.csv",
      name: "sample_sales.csv",
      isDirectory: false,
      parentPath: "/project/data",
      content: `date,region,product,units_sold,revenue,cost,customer_segment
2025-01-05,North,Widget A,150,22500.00,13500.00,Enterprise
2025-01-05,South,Widget A,89,13350.00,8010.00,SMB
2025-01-05,East,Widget B,200,50000.00,30000.00,Enterprise
2025-01-05,West,Widget B,45,11250.00,6750.00,Government
2025-01-12,North,Widget A,175,26250.00,15750.00,Enterprise
2025-01-12,South,Widget C,60,18000.00,9000.00,SMB
2025-01-12,East,Widget A,130,19500.00,11700.00,Enterprise
2025-01-12,West,Widget C,95,28500.00,14250.00,Government
2025-01-19,North,Widget B,220,55000.00,33000.00,Enterprise
2025-01-19,South,Widget A,110,16500.00,9900.00,SMB
2025-01-19,East,Widget C,85,25500.00,12750.00,Enterprise
2025-01-19,West,Widget A,70,10500.00,6300.00,Government
2025-01-26,North,Widget C,140,42000.00,21000.00,Enterprise
2025-01-26,South,Widget B,65,16250.00,9750.00,SMB
2025-01-26,East,Widget A,190,28500.00,17100.00,Enterprise
2025-01-26,West,Widget B,55,13750.00,8250.00,Government
2025-02-02,North,Widget A,160,24000.00,14400.00,Enterprise
2025-02-02,South,Widget C,75,22500.00,11250.00,SMB
2025-02-02,East,Widget B,210,52500.00,31500.00,Enterprise
2025-02-02,West,Widget A,80,12000.00,7200.00,Government
2025-02-09,North,Widget B,195,48750.00,29250.00,Enterprise
2025-02-09,South,Widget A,100,15000.00,9000.00,SMB
2025-02-09,East,Widget C,120,36000.00,18000.00,Enterprise
2025-02-09,West,Widget C,50,15000.00,7500.00,Government
`,
    },

    // ── /project/data/analysis_report.md — Template for data analysis task ──
    {
      userId,
      path: "/project/data/analysis_report.md",
      name: "analysis_report.md",
      isDirectory: false,
      parentPath: "/project/data",
      content: `# Sales Data Analysis Report

**Prepared by:** [YOUR NAME]
**Date:** [DATE]
**Client:** DataFlow Inc.

## Executive Summary

<!-- 
TASK: Write a 3-5 sentence executive summary of the key findings 
from the sample_sales.csv data. Highlight the most important trends 
and actionable insights for the client.
-->

[YOUR EXECUTIVE SUMMARY HERE]


## 1. Revenue Analysis

<!-- 
TASK: Analyze the revenue data. Answer these questions:
- What is the total revenue across all regions and products?
- Which region generates the most revenue?
- Which product has the highest revenue per unit?
- What is the revenue trend over the 6-week period?
-->

### Total Revenue by Region

| Region | Total Revenue | % of Total |
|---|---|---|
| North | [CALCULATE] | [CALCULATE] |
| South | [CALCULATE] | [CALCULATE] |
| East | [CALCULATE] | [CALCULATE] |
| West | [CALCULATE] | [CALCULATE] |
| **Total** | **[CALCULATE]** | **100%** |

### Revenue by Product

| Product | Total Revenue | Units Sold | Revenue per Unit |
|---|---|---|---|
| Widget A | [CALCULATE] | [CALCULATE] | [CALCULATE] |
| Widget B | [CALCULATE] | [CALCULATE] | [CALCULATE] |
| Widget C | [CALCULATE] | [CALCULATE] | [CALCULATE] |


## 2. Profitability Analysis

<!-- 
TASK: Calculate profit margins. For each product:
- Profit = Revenue - Cost
- Margin % = (Profit / Revenue) × 100
Which product is most profitable? Which region?
-->

### Profit Margins by Product

| Product | Total Revenue | Total Cost | Profit | Margin % |
|---|---|---|---|---|
| Widget A | [CALCULATE] | [CALCULATE] | [CALCULATE] | [CALCULATE] |
| Widget B | [CALCULATE] | [CALCULATE] | [CALCULATE] | [CALCULATE] |
| Widget C | [CALCULATE] | [CALCULATE] | [CALCULATE] | [CALCULATE] |


## 3. Customer Segment Analysis

<!-- 
TASK: Break down performance by customer segment (Enterprise, SMB, Government).
- Which segment drives the most revenue?
- Which segment has the highest growth potential?
-->

[YOUR SEGMENT ANALYSIS HERE]


## 4. Recommendations

<!-- 
TASK: Based on your analysis, provide 3-5 specific, actionable 
recommendations for the client. Each recommendation should reference 
the data that supports it.
-->

1. [RECOMMENDATION 1 WITH DATA SUPPORT]
2. [RECOMMENDATION 2 WITH DATA SUPPORT]
3. [RECOMMENDATION 3 WITH DATA SUPPORT]


## 5. Dashboard Widget Recommendations

<!-- 
TASK: Based on the analysis, recommend which dashboard widgets 
the client should prioritize. Suggest specific chart types and 
the data they should display.
-->

| Widget | Chart Type | Data Displayed | Priority |
|---|---|---|---|
| [WIDGET 1] | [TYPE] | [DATA] | [HIGH/MED/LOW] |
| [WIDGET 2] | [TYPE] | [DATA] | [HIGH/MED/LOW] |
| [WIDGET 3] | [TYPE] | [DATA] | [HIGH/MED/LOW] |
`,
    },

    // ── /project/src/data_validator.py — Has bugs, student must fix ──
    {
      userId,
      path: "/project/src/data_validator.py",
      name: "data_validator.py",
      isDirectory: false,
      parentPath: "/project/src",
      content: `"""
DataFlow Analytics Platform - Data Validation Module

This module validates incoming CSV data files before they enter
the transformation pipeline. It checks schema conformance, data
types, value ranges, and data quality rules.

KNOWN ISSUES (reported by QA):
1. The validate_row function doesn't properly handle empty strings
   in numeric fields — it should treat them as missing values, not
   raise a type error.
2. The check_duplicates function has an off-by-one error that
   causes it to miss the last row when checking for duplicates.
3. The validate_date_format function accepts dates in the future
   beyond 2026, which should be rejected for historical sales data.
4. The generate_report function calculates the error_rate incorrectly —
   it divides by total_rows but should divide by total_checked.

Fix all four bugs and add proper error handling.
"""

from datetime import datetime
from typing import Any


# Expected schema for sales data
SALES_SCHEMA = {
    "date": {"type": "date", "format": "%Y-%m-%d", "required": True},
    "region": {"type": "string", "allowed": ["North", "South", "East", "West"], "required": True},
    "product": {"type": "string", "required": True},
    "units_sold": {"type": "integer", "min": 0, "required": True},
    "revenue": {"type": "float", "min": 0, "required": True},
    "cost": {"type": "float", "min": 0, "required": True},
    "customer_segment": {"type": "string", "allowed": ["Enterprise", "SMB", "Government"], "required": True},
}


class ValidationError:
    def __init__(self, row_num: int, column: str, message: str):
        self.row_num = row_num
        self.column = column
        self.message = message

    def __repr__(self):
        return f"Row {self.row_num}, Column '{self.column}': {self.message}"


def validate_row(row: dict, row_num: int, schema: dict) -> list:
    """Validate a single row against the schema.
    
    BUG #1: Empty strings in numeric fields cause TypeError instead
    of being treated as missing values. Fix this.
    """
    errors = []
    
    for col_name, rules in schema.items():
        value = row.get(col_name)
        
        # Check required fields
        if rules.get("required") and value is None:
            errors.append(ValidationError(row_num, col_name, "Required field is missing"))
            continue
        
        if value is None:
            continue
        
        # Type checking — BUG: empty string "" is not handled
        if rules["type"] == "integer":
            try:
                int(value)
            except (ValueError, TypeError):
                errors.append(ValidationError(row_num, col_name, f"Expected integer, got '{value}'"))
        
        elif rules["type"] == "float":
            try:
                float(value)
            except (ValueError, TypeError):
                errors.append(ValidationError(row_num, col_name, f"Expected float, got '{value}'"))
        
        elif rules["type"] == "date":
            if not validate_date_format(value, rules.get("format", "%Y-%m-%d")):
                errors.append(ValidationError(row_num, col_name, f"Invalid date format: '{value}'"))
        
        # Range checking
        if rules["type"] in ("integer", "float") and "min" in rules:
            try:
                num_val = float(value)
                if num_val < rules["min"]:
                    errors.append(ValidationError(row_num, col_name, f"Value {num_val} below minimum {rules['min']}"))
            except (ValueError, TypeError):
                pass
        
        # Allowed values
        if "allowed" in rules and value not in rules["allowed"]:
            errors.append(ValidationError(row_num, col_name, f"Value '{value}' not in allowed values: {rules['allowed']}"))
    
    return errors


def validate_date_format(value: str, fmt: str) -> bool:
    """Check if a date string matches the expected format.
    
    BUG #3: This function accepts any valid date, including future dates
    beyond 2026. For historical sales data, dates should not be after
    the current year (2026). Add a check to reject future dates.
    """
    try:
        datetime.strptime(value, fmt)
        return True
    except ValueError:
        return False


def check_duplicates(rows: list[dict], key_columns: list[str]) -> list[int]:
    """Find duplicate rows based on key columns.
    
    BUG #2: Off-by-one error — the loop stops one row early,
    missing the last row. Fix the range.
    """
    seen = set()
    duplicate_indices = []
    
    for i in range(len(rows) - 1):  # BUG: should be range(len(rows))
        key = tuple(rows[i].get(col) for col in key_columns)
        if key in seen:
            duplicate_indices.append(i)
        else:
            seen.add(key)
    
    return duplicate_indices


def generate_report(total_rows: int, errors: list, duplicates: list) -> dict:
    """Generate a validation summary report.
    
    BUG #4: error_rate divides by total_rows but should divide by
    total_checked (total_rows minus skipped rows). Since we don't
    skip rows in this version, total_checked == total_rows, but the
    variable name and logic should be correct for future use.
    Also, the report should include the duplicate count.
    """
    total_checked = total_rows  # In future, subtract skipped rows
    error_count = len(errors)
    
    return {
        "total_rows": total_rows,
        "total_checked": total_checked,
        "error_count": error_count,
        "duplicate_count": len(duplicates),
        "error_rate": error_count / total_rows if total_rows > 0 else 0,  # BUG: should use total_checked
        "is_valid": error_count == 0 and len(duplicates) == 0,
        "errors": [str(e) for e in errors[:20]],  # First 20 errors
        "duplicate_rows": duplicates[:10],  # First 10 duplicate indices
    }


def validate_csv_data(rows: list[dict], schema: dict = None) -> dict:
    """Main validation entry point.
    
    Validates all rows and returns a comprehensive report.
    """
    if schema is None:
        schema = SALES_SCHEMA
    
    all_errors = []
    for i, row in enumerate(rows):
        row_errors = validate_row(row, i + 1, schema)
        all_errors.extend(row_errors)
    
    duplicates = check_duplicates(rows, ["date", "region", "product"])
    
    return generate_report(len(rows), all_errors, duplicates)
`,
    },

    // ── /project/tests/test_validator.py — Test file for the validator ──
    {
      userId,
      path: "/project/tests/test_validator.py",
      name: "test_validator.py",
      isDirectory: false,
      parentPath: "/project/tests",
      content: `"""
Unit Tests for Data Validation Module

TASK: Complete the test cases marked with TODO.
Each test should verify that the corresponding bug fix works correctly.
Run all tests and ensure they pass.
"""

import unittest
from src.data_validator import (
    validate_row,
    validate_date_format,
    check_duplicates,
    generate_report,
    validate_csv_data,
    SALES_SCHEMA,
)


class TestValidateRow(unittest.TestCase):
    
    def test_valid_row(self):
        """A fully valid row should produce no errors."""
        row = {
            "date": "2025-01-05",
            "region": "North",
            "product": "Widget A",
            "units_sold": "150",
            "revenue": "22500.00",
            "cost": "13500.00",
            "customer_segment": "Enterprise",
        }
        errors = validate_row(row, 1, SALES_SCHEMA)
        self.assertEqual(len(errors), 0)
    
    def test_missing_required_field(self):
        """Missing required field should produce an error."""
        row = {"date": "2025-01-05", "region": "North"}
        errors = validate_row(row, 1, SALES_SCHEMA)
        self.assertTrue(len(errors) > 0)
    
    def test_empty_string_numeric_field(self):
        """BUG #1: Empty string in numeric field should be treated as missing,
        not raise a TypeError.
        
        TODO: Write this test. Create a row where units_sold is "" (empty string).
        The validator should treat it as a missing/invalid value and add a 
        validation error — NOT crash with a TypeError.
        """
        # TODO: Implement this test
        pass
    
    def test_invalid_region(self):
        """Invalid region value should produce an error."""
        row = {
            "date": "2025-01-05",
            "region": "Central",
            "product": "Widget A",
            "units_sold": "150",
            "revenue": "22500.00",
            "cost": "13500.00",
            "customer_segment": "Enterprise",
        }
        errors = validate_row(row, 1, SALES_SCHEMA)
        region_errors = [e for e in errors if e.column == "region"]
        self.assertTrue(len(region_errors) > 0)


class TestDateValidation(unittest.TestCase):
    
    def test_valid_date(self):
        self.assertTrue(validate_date_format("2025-01-05", "%Y-%m-%d"))
    
    def test_invalid_format(self):
        self.assertFalse(validate_date_format("01/05/2025", "%Y-%m-%d"))
    
    def test_future_date_rejected(self):
        """BUG #3: Dates beyond 2026 should be rejected.
        
        TODO: Write this test. Verify that a date like "2030-01-01" is 
        rejected by validate_date_format.
        """
        # TODO: Implement this test
        pass


class TestDuplicateDetection(unittest.TestCase):
    
    def test_no_duplicates(self):
        rows = [
            {"date": "2025-01-05", "region": "North", "product": "A"},
            {"date": "2025-01-05", "region": "South", "product": "A"},
        ]
        dupes = check_duplicates(rows, ["date", "region", "product"])
        self.assertEqual(len(dupes), 0)
    
    def test_last_row_duplicate(self):
        """BUG #2: The last row should be checked for duplicates too.
        
        TODO: Write this test. Create a list where the LAST row is a 
        duplicate of an earlier row. Verify it is detected.
        """
        # TODO: Implement this test
        pass


class TestReportGeneration(unittest.TestCase):
    
    def test_error_rate_calculation(self):
        """BUG #4: error_rate should use total_checked, not total_rows.
        
        TODO: Write this test. Call generate_report and verify that
        error_rate equals error_count / total_checked.
        """
        # TODO: Implement this test
        pass
    
    def test_valid_report(self):
        report = generate_report(100, [], [])
        self.assertTrue(report["is_valid"])
        self.assertEqual(report["error_count"], 0)


if __name__ == "__main__":
    unittest.main()
`,
    },

    // ── /project/src/config.py — Configuration file ──
    {
      userId,
      path: "/project/src/config.py",
      name: "config.py",
      isDirectory: false,
      parentPath: "/project/src",
      content: `"""
DataFlow Analytics Platform - Configuration

Application configuration with environment-based overrides.
"""

import os

class Config:
    """Base configuration."""
    APP_NAME = "DataFlow Analytics Platform"
    VERSION = "0.1.0"
    DEBUG = False
    
    # Database
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = int(os.getenv("DB_PORT", "5432"))
    DB_NAME = os.getenv("DB_NAME", "dataflow")
    DB_USER = os.getenv("DB_USER", "dataflow_app")
    
    # File upload limits
    MAX_UPLOAD_SIZE_MB = 50
    ALLOWED_EXTENSIONS = {"csv", "json"}
    
    # Dashboard settings
    MAX_WIDGETS_PER_DASHBOARD = 12
    DASHBOARD_REFRESH_INTERVAL = 60  # seconds
    
    # Alert settings
    ALERT_RETENTION_DAYS = 90
    
    @property
    def DATABASE_URL(self):
        return f"postgresql://{self.DB_USER}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"


class DevelopmentConfig(Config):
    DEBUG = True


class ProductionConfig(Config):
    DEBUG = False


def get_config():
    env = os.getenv("APP_ENV", "development")
    configs = {
        "development": DevelopmentConfig,
        "production": ProductionConfig,
    }
    return configs.get(env, DevelopmentConfig)()
`,
    },

    // ── /project/docs/client_email_draft.md — Email writing task ──
    {
      userId,
      path: "/project/docs/client_email_draft.md",
      name: "client_email_draft.md",
      isDirectory: false,
      parentPath: "/project/docs",
      content: `# Client Status Update Email — Draft

<!-- 
TASK: Write a professional status update email to the client (James Morrison, 
VP of Product at DataFlow Inc.). This is a Week 2 progress update.

Requirements:
- Professional tone appropriate for a VP-level stakeholder
- Summarize progress on the design phase
- Mention any risks or blockers
- Include next steps with timeline
- Keep it concise (under 300 words)
- Use proper email formatting

Context:
- The design phase is 70% complete
- The requirements review is done
- The system design document is in progress
- One risk: the SSO integration may require additional time due to 
  client's identity provider using a non-standard SAML configuration
-->

**To:** James Morrison <j.morrison@dataflow.io>
**From:** [YOUR NAME] <[your.email]@apexconsulting.com>
**CC:** David Park <s.chen@apexconsulting.com>
**Subject:** DataFlow Analytics Platform — Week 2 Status Update

Dear Mr. Morrison,

[YOUR EMAIL BODY HERE]

Best regards,
[YOUR NAME]
Junior Consultant, Apex Consulting Group
`,
    },
  ];

  for (const file of defaultFiles) {
    await db.insert(workspaceFiles).values(file);
  }
}

// ═══════════════════════════════════════════════════════════════
// SEED: Initial Tasks — Real, concrete deliverables with linked files
// ═══════════════════════════════════════════════════════════════
export async function seedInitialTasks(userId: number) {
  const db = await getDb();
  if (!db) return;

  const existingTasks = await getUserTasks(userId);
  if (existingTasks.length > 0) return;

  const now = new Date();
  const defaultTasks: Array<Omit<InsertTask, 'id'>> = [
    {
      userId,
      title: "Complete the System Design Document",
      description: `Your manager David Park has assigned you to complete the system design document for the DataFlow Analytics Platform. Open design.md — this is the main file you need to edit. Use requirements.md as your reference guide (read-only).

The design document has placeholder sections marked with [YOUR ... HERE] tags. Your job is to replace every placeholder with real, substantive technical content based on the client's requirements.

1. Read requirements.md first to understand the client constraints (AWS, PostgreSQL, 500 concurrent users, <2s dashboard load)
2. Open design.md and fill in the Architecture Overview section with a high-level system description
3. Complete the Technology Stack table — list each technology and write a 1-2 sentence justification
4. Write component designs for all three services: Data Ingestion, Transformation Engine, and Dashboard
5. Design the database schema with at least 6 tables showing columns, types, and relationships
6. Define REST API endpoints for the core features with HTTP methods and example payloads
7. Write the Security Architecture section covering SSO, RBAC, and encryption requirements
8. Complete the Deployment Strategy section with specific AWS services and a CI/CD pipeline description`,
      priority: "high",
      status: "pending",
      deliverables: JSON.stringify([
        "Completed architecture overview with diagram description",
        "Technology stack table with justified choices",
        "Component designs for ingestion, transformation, and dashboard services",
        "Database schema with at least 6 tables",
        "API endpoint definitions for core features",
        "Security architecture covering SSO, RBAC, and encryption",
        "AWS deployment architecture with CI/CD pipeline",
      ]) as any,
      acceptanceCriteria: JSON.stringify([
        "All placeholder sections in design.md are replaced with substantive content",
        "Technology choices are justified with reference to specific requirements",
        "Architecture supports 500 concurrent users and <2s dashboard render time",
        "Security design addresses all requirements (AES-256, TLS 1.3, SAML SSO)",
        "Data model includes proper relationships and covers all functional requirements",
        "API design follows RESTful conventions with proper HTTP methods",
        "Deployment strategy uses appropriate AWS services",
      ]) as any,
      linkedFiles: JSON.stringify([
        "/project/docs/design.md",
        "/project/docs/requirements.md",
      ]) as any,
      deadlineAt: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
      assignedBy: "David Park",
      orderIndex: 0,
    },
    {
      userId,
      title: "Analyze Sales Data and Complete the Report",
      description: `The client DataFlow Inc. sent us a sample sales dataset to validate our analytics approach. Your job is to analyze the CSV data and complete the report template. This report will be shown directly to the client.

Open sample_sales.csv to see the raw data (it has columns for Region, Product, Units, Revenue, Cost, Customer Segment). Then open analysis_report.md and fill in every section.

1. Open sample_sales.csv and study the data — note the columns: Region, Product, Units Sold, Revenue, Cost, Customer Segment
2. Calculate total revenue by region (North, South, East, West) and compute each region's percentage of total
3. Calculate total revenue by product and compute revenue-per-unit for each product
4. Calculate profit (Revenue minus Cost) and profit margin percentage for each product
5. Count transactions by customer segment (Enterprise, SMB, Startup) and note average deal sizes
6. Write an executive summary highlighting the top 3 key findings from your analysis
7. Write 3-5 specific, data-backed recommendations (e.g., "Increase focus on Region X which drives Y% of revenue")
8. Suggest 4-5 dashboard widgets that would help the client monitor these metrics going forward`,
      priority: "high",
      status: "pending",
      deliverables: JSON.stringify([
        "Executive summary with key findings",
        "Revenue analysis table by region with percentages",
        "Revenue analysis table by product with per-unit calculations",
        "Profitability analysis with margin percentages",
        "Customer segment breakdown and insights",
        "3-5 data-backed recommendations",
        "Dashboard widget recommendations table",
      ]) as any,
      acceptanceCriteria: JSON.stringify([
        "All numerical calculations are correct (verify totals match CSV data)",
        "Revenue percentages add up to 100%",
        "Profit margins are calculated correctly (Profit/Revenue × 100)",
        "Executive summary is concise and highlights key insights",
        "Recommendations are specific and reference supporting data",
        "Dashboard widget suggestions align with the analysis findings",
        "Professional formatting and clear writing throughout",
      ]) as any,
      linkedFiles: JSON.stringify([
        "/project/data/analysis_report.md",
        "/project/data/sample_sales.csv",
      ]) as any,
      deadlineAt: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000),
      assignedBy: "David Park",
      orderIndex: 1,
    },
    {
      userId,
      title: "Fix Bugs in the Data Validator Module",
      description: `QA has found 4 bugs in our data validation module. Each bug is marked with a comment in the code explaining what's wrong. You need to fix all 4 bugs in data_validator.py and then write tests in test_validator.py to prove your fixes work.

Open data_validator.py and look for the BUG comments. Each one describes the expected behavior vs. what actually happens.

1. Fix Bug #1 in validate_row(): when a numeric field gets an empty string "", it crashes with TypeError — it should treat "" as a missing value and log an error instead
2. Fix Bug #2 in check_duplicates(): the loop uses range(len(data)-1) which skips the last row — change it to check ALL rows including the last one
3. Fix Bug #3 in validate_date_format(): it accepts dates in the future (year 2030, 2099, etc.) — add a check to reject any date with year > 2026
4. Fix Bug #4 in generate_report(): error_rate divides by total_rows instead of total_checked — fix the denominator
5. Open test_validator.py and find the 4 TODO test cases
6. Write a test that passes an empty string to a numeric field and verifies no crash occurs
7. Write a test that puts a duplicate in the last row and verifies it gets detected
8. Write a test with a future date (e.g., 2030-01-01) and verifies it gets rejected
9. Write a test that verifies error_rate equals errors/total_checked (not errors/total_rows)`,
      priority: "critical",
      status: "pending",
      deliverables: JSON.stringify([
        "Fixed data_validator.py with all 4 bugs resolved",
        "Completed test_validator.py with all TODO tests implemented",
        "All tests should pass when run",
      ]) as any,
      acceptanceCriteria: JSON.stringify([
        "Bug #1: Empty string '' in numeric fields is treated as missing value, not TypeError",
        "Bug #2: check_duplicates checks ALL rows including the last one",
        "Bug #3: validate_date_format rejects dates with year > 2026",
        "Bug #4: error_rate uses total_checked instead of total_rows",
        "All four TODO test cases are implemented with meaningful assertions",
        "Test for empty string verifies no crash and proper error message",
        "Test for last-row duplicate verifies detection",
        "Test for future date verifies rejection",
        "Test for error_rate verifies correct calculation",
      ]) as any,
      linkedFiles: JSON.stringify([
        "/project/src/data_validator.py",
        "/project/tests/test_validator.py",
      ]) as any,
      deadlineAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
      assignedBy: "David Park",
      orderIndex: 2,
    },
    {
      userId,
      title: "Draft Client Status Update Email",
      description: `Your manager David Park needs you to draft a Week 2 progress update email to the client. The recipient is James Morrison, VP of Product at DataFlow Inc. Sarah will review it before sending, so it needs to be polished.

Open client_email_draft.md — it has a template with instructions on what to include in each section.

1. Write a professional greeting addressing James Morrison by name
2. Write a progress summary: the design phase is approximately 70% complete, system architecture is finalized, and data model design is underway
3. Mention the SSO integration risk: the client's legacy SAML provider may need a custom adapter, which could add 1-2 weeks — propose starting a parallel investigation
4. Outline next steps with specific dates: design review meeting next Friday, development sprint starting the following Monday
5. Keep the total email under 300 words — executives prefer concise updates
6. End with a professional sign-off using your name and title (Junior Consultant)
7. Review the entire email for tone — it should be confident but not overpromising, and flag risks honestly`,
      priority: "medium",
      status: "pending",
      deliverables: JSON.stringify([
        "Complete professional email in client_email_draft.md",
      ]) as any,
      acceptanceCriteria: JSON.stringify([
        "Professional tone appropriate for VP-level stakeholder",
        "Progress summary is clear and specific (design phase 70% complete)",
        "SSO integration risk is mentioned with proposed mitigation",
        "Next steps include specific timeline commitments",
        "Email is under 300 words",
        "Proper email formatting with greeting and sign-off",
      ]) as any,
      linkedFiles: JSON.stringify([
        "/project/docs/client_email_draft.md",
      ]) as any,
      deadlineAt: new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000),
      assignedBy: "David Park",
      orderIndex: 3,
    },
  ];

  for (const task of defaultTasks) {
    const insertData: Record<string, unknown> = { ...task };
    if (task.deliverables) insertData.deliverables = typeof task.deliverables === 'string' ? task.deliverables : JSON.stringify(task.deliverables);
    if (task.acceptanceCriteria) insertData.acceptanceCriteria = typeof task.acceptanceCriteria === 'string' ? task.acceptanceCriteria : JSON.stringify(task.acceptanceCriteria);
    if (task.linkedFiles) insertData.linkedFiles = typeof task.linkedFiles === 'string' ? task.linkedFiles : JSON.stringify(task.linkedFiles);
    await db.insert(tasks).values(insertData as any);
  }
}

// ═══════════════════════════════════════════════════════════════
// AGENT EVENTS & ACTIONS (Orchestrator Audit Trail)
// ═══════════════════════════════════════════════════════════════

export async function createAgentEvent(data: InsertAgentEvent) {
  const db = await getDb();
  if (!db) return null;
  const insertData: Record<string, unknown> = { ...data };
  if (data.payload) insertData.payload = JSON.stringify(data.payload);
  const result = await db.insert(agentEvents).values(insertData as any);
  const rows = await db.select().from(agentEvents).where(eq(agentEvents.id, result[0].insertId)).limit(1);
  return rows[0] ?? null;
}

export async function getAgentEvent(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(agentEvents).where(eq(agentEvents.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function updateAgentEvent(id: number, data: Partial<InsertAgentEvent>) {
  const db = await getDb();
  if (!db) return;
  const updateData: Record<string, unknown> = {};
  if (data.status !== undefined) updateData.status = data.status;
  if (data.error !== undefined) updateData.error = data.error;
  if (data.completedAt !== undefined) updateData.completedAt = data.completedAt;
  await db.update(agentEvents).set(updateData).where(eq(agentEvents.id, id));
}

export async function getRecentAgentEvents(userId: number, limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentEvents).where(eq(agentEvents.userId, userId)).orderBy(desc(agentEvents.createdAt)).limit(limit);
}

export async function createAgentAction(data: InsertAgentAction) {
  const db = await getDb();
  if (!db) return null;
  const insertData: Record<string, unknown> = { ...data };
  if (data.payload) insertData.payload = JSON.stringify(data.payload);
  const result = await db.insert(agentActions).values(insertData as any);
  const rows = await db.select().from(agentActions).where(eq(agentActions.id, result[0].insertId)).limit(1);
  return rows[0] ?? null;
}

export async function updateAgentAction(id: number, data: Partial<InsertAgentAction>) {
  const db = await getDb();
  if (!db) return;
  const updateData: Record<string, unknown> = {};
  if (data.status !== undefined) updateData.status = data.status;
  if (data.error !== undefined) updateData.error = data.error;
  if (data.executedAt !== undefined) updateData.executedAt = data.executedAt;
  await db.update(agentActions).set(updateData).where(eq(agentActions.id, id));
}

export async function getOverdueTasks() {
  const db = await getDb();
  if (!db) return [];
  const now = new Date();
  return db.select().from(tasks).where(
    and(
      lt(tasks.deadlineAt, now),
      notInArray(tasks.status, ["completed", "overdue"])
    )
  );
}

export async function getRecentAgentActions(userId: number, limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentActions).where(eq(agentActions.userId, userId)).orderBy(desc(agentActions.createdAt)).limit(limit);
}

export async function getActionsForEvent(eventId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentActions).where(eq(agentActions.eventId, eventId)).orderBy(asc(agentActions.createdAt));
}

export async function getAgentActionsByType(userId: number, actionType: string, limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentActions)
    .where(and(eq(agentActions.userId, userId), eq(agentActions.actionType, actionType)))
    .orderBy(desc(agentActions.createdAt))
    .limit(limit);
}

// ─── Reset Student Data ───
export async function resetStudentData(userId: number) {
  const db = await getDb();
  if (!db) return;

  // Delete in order respecting foreign key constraints
  await db.delete(agentActions).where(eq(agentActions.userId, userId));
  await db.delete(agentEvents).where(eq(agentEvents.userId, userId));
  await db.delete(evaluations).where(eq(evaluations.userId, userId));
  await db.delete(submissions).where(eq(submissions.userId, userId));
  await db.delete(messages).where(eq(messages.userId, userId));
  await db.delete(tasks).where(eq(tasks.userId, userId));
  await db.delete(workspaceFiles).where(eq(workspaceFiles.userId, userId));
  await db.delete(interviews).where(eq(interviews.userId, userId));
  await db.delete(studentProfiles).where(eq(studentProfiles.userId, userId));
}


// ═══════════════════════════════════════════════════════════════════════════════
// ACADEMIC VALIDATION LAYER
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Assessments ───

export async function createAssessment(data: InsertAssessment) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(assessments).values(data).$returningId();
  return result;
}

export async function getUserAssessment(userId: number, type: "pre" | "post") {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(assessments)
    .where(and(eq(assessments.userId, userId), eq(assessments.type, type)))
    .orderBy(desc(assessments.createdAt))
    .limit(1);
  return rows[0] || null;
}

export async function getUserAssessments(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(assessments)
    .where(eq(assessments.userId, userId))
    .orderBy(desc(assessments.createdAt));
}

// ─── Reflections ───

export async function createReflection(data: InsertReflection) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(reflections).values(data).$returningId();
  return result;
}

export async function getUserReflections(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(reflections)
    .where(eq(reflections.userId, userId))
    .orderBy(desc(reflections.createdAt));
}

export async function getReflectionForTask(userId: number, taskId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(reflections)
    .where(and(eq(reflections.userId, userId), eq(reflections.taskId, taskId)))
    .limit(1);
  return rows[0] || null;
}

// ─── Learning Snapshots ───

export async function createLearningSnapshot(data: InsertLearningSnapshot) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(learningSnapshots).values(data).$returningId();
  return result;
}

export async function getUserLearningSnapshots(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(learningSnapshots)
    .where(eq(learningSnapshots.userId, userId))
    .orderBy(learningSnapshots.taskNumber);
}

export async function getLatestLearningSnapshot(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(learningSnapshots)
    .where(eq(learningSnapshots.userId, userId))
    .orderBy(desc(learningSnapshots.taskNumber))
    .limit(1);
  return rows[0] || null;
}

// ─── Learning Analytics Computed Metrics ───

export async function computeLearningAnalytics(userId: number) {
  const snapshots = await getUserLearningSnapshots(userId);
  const evals = await getUserEvaluations(userId);
  const allReflections = await getUserReflections(userId);
  const preAssessment = await getUserAssessment(userId, "pre");
  const postAssessment = await getUserAssessment(userId, "post");
  const allTasks = await getUserTasks(userId);
  const allMessages = await getRecentMessages(userId, 1000);

  if (snapshots.length === 0 && evals.length === 0) {
    return {
      hasData: false,
      taskCount: 0,
      snapshots: [],
      kpis: null,
      prePost: null,
      trends: null,
    };
  }

  // ── KPI Calculations ──
  const completedTasks = allTasks.filter(t => t.status === "completed");
  const totalRevisions = snapshots.reduce((s, sn) => s + sn.revisionCount, 0);
  const totalEscalations = snapshots.reduce((s, sn) => s + sn.escalationCount, 0);
  const deadlinesMet = snapshots.filter(sn => sn.deadlineMet).length;
  const studentMessages = allMessages.filter(m => m.isFromUser).length;

  // Skill Growth Delta: difference between first and last snapshot average scores
  const firstScore = snapshots.length > 0 ? snapshots[0].overallScore : 0;
  const lastScore = snapshots.length > 0 ? snapshots[snapshots.length - 1].overallScore : 0;
  const skillGrowthDelta = lastScore - firstScore;

  // Revision Reduction Rate: compare first-half vs second-half revision counts
  const halfIdx = Math.floor(snapshots.length / 2);
  const firstHalfRevisions = snapshots.slice(0, Math.max(halfIdx, 1)).reduce((s, sn) => s + sn.revisionCount, 0);
  const secondHalfRevisions = snapshots.slice(halfIdx).reduce((s, sn) => s + sn.revisionCount, 0);
  const firstHalfCount = Math.max(halfIdx, 1);
  const secondHalfCount = Math.max(snapshots.length - halfIdx, 1);
  const revisionReductionRate = firstHalfCount > 0 && secondHalfCount > 0
    ? ((firstHalfRevisions / firstHalfCount) - (secondHalfRevisions / secondHalfCount)) / Math.max(firstHalfRevisions / firstHalfCount, 1) * 100
    : 0;

  // Autonomy Index: decreasing help-seeking over time (lower agent interaction per task = more autonomous)
  const firstHalfInteractions = snapshots.slice(0, Math.max(halfIdx, 1)).reduce((s, sn) => s + sn.agentInteractionCount, 0) / firstHalfCount;
  const secondHalfInteractions = snapshots.slice(halfIdx).reduce((s, sn) => s + sn.agentInteractionCount, 0) / secondHalfCount;
  const autonomyIndex = firstHalfInteractions > 0
    ? ((firstHalfInteractions - secondHalfInteractions) / firstHalfInteractions) * 100
    : 0;

  // Time Efficiency: improvement in time-to-completion
  const timesWithData = snapshots.filter(sn => sn.timeToCompletionMinutes && sn.timeToCompletionMinutes > 0);
  const firstHalfTime = timesWithData.slice(0, Math.max(Math.floor(timesWithData.length / 2), 1));
  const secondHalfTime = timesWithData.slice(Math.floor(timesWithData.length / 2));
  const avgFirstTime = firstHalfTime.length > 0 ? firstHalfTime.reduce((s, sn) => s + (sn.timeToCompletionMinutes || 0), 0) / firstHalfTime.length : 0;
  const avgSecondTime = secondHalfTime.length > 0 ? secondHalfTime.reduce((s, sn) => s + (sn.timeToCompletionMinutes || 0), 0) / secondHalfTime.length : 0;
  const timeEfficiencyDelta = avgFirstTime > 0 ? ((avgFirstTime - avgSecondTime) / avgFirstTime) * 100 : 0;

  // Self-Assessment Calibration: correlation between self-scores and actual scores
  const reflectionsWithEvals = allReflections.filter(r => r.taskId).map(r => {
    const evalForTask = evals.find(e => e.taskId === r.taskId);
    return evalForTask ? { selfScore: r.selfScoreQuality, actualScore: evalForTask.overallScore } : null;
  }).filter(Boolean) as { selfScore: number; actualScore: number }[];

  let calibrationAccuracy = 0;
  if (reflectionsWithEvals.length > 0) {
    const totalDiff = reflectionsWithEvals.reduce((s, r) => s + Math.abs(r.selfScore - r.actualScore), 0);
    calibrationAccuracy = Math.max(0, 100 - (totalDiff / reflectionsWithEvals.length) * 25); // 0 diff = 100%, 4 diff = 0%
  }

  // ── Pre/Post Comparison ──
  let prePostComparison = null;
  if (preAssessment && postAssessment) {
    const dimensions = [
      "technicalConfidence", "debuggingConfidence", "architectureConfidence",
      "communicationConfidence", "deadlineConfidence", "feedbackConfidence", "teamworkConfidence",
      "workplaceReadiness", "interviewReadiness", "coopReadiness",
    ] as const;

    const deltas = dimensions.map(dim => ({
      dimension: dim,
      pre: (preAssessment as any)[dim] as number,
      post: (postAssessment as any)[dim] as number,
      delta: ((postAssessment as any)[dim] as number) - ((preAssessment as any)[dim] as number),
    }));

    const avgPreScore = deltas.reduce((s, d) => s + d.pre, 0) / deltas.length;
    const avgPostScore = deltas.reduce((s, d) => s + d.post, 0) / deltas.length;

    prePostComparison = {
      deltas,
      avgPreScore: +avgPreScore.toFixed(2),
      avgPostScore: +avgPostScore.toFixed(2),
      overallDelta: +(avgPostScore - avgPreScore).toFixed(2),
      percentImprovement: +((avgPostScore - avgPreScore) / avgPreScore * 100).toFixed(1),
    };
  }

  // ── Score Trends (per dimension over time) ──
  const trends = {
    overall: snapshots.map(sn => ({ task: sn.taskNumber, score: sn.overallScore })),
    correctness: snapshots.map(sn => ({ task: sn.taskNumber, score: sn.correctnessScore })),
    structure: snapshots.map(sn => ({ task: sn.taskNumber, score: sn.structureScore })),
    reasoning: snapshots.map(sn => ({ task: sn.taskNumber, score: sn.reasoningScore })),
    completeness: snapshots.map(sn => ({ task: sn.taskNumber, score: sn.completenessScore })),
    professionalism: snapshots.map(sn => ({ task: sn.taskNumber, score: sn.professionalismScore })),
    revisions: snapshots.map(sn => ({ task: sn.taskNumber, count: sn.revisionCount })),
    timeToCompletion: snapshots.filter(sn => sn.timeToCompletionMinutes).map(sn => ({ task: sn.taskNumber, minutes: sn.timeToCompletionMinutes })),
  };

  return {
    hasData: true,
    taskCount: completedTasks.length,
    snapshots,
    kpis: {
      skillGrowthDelta,
      revisionReductionRate: +revisionReductionRate.toFixed(1),
      autonomyIndex: +autonomyIndex.toFixed(1),
      timeEfficiencyDelta: +timeEfficiencyDelta.toFixed(1),
      calibrationAccuracy: +calibrationAccuracy.toFixed(1),
      deadlineComplianceRate: snapshots.length > 0 ? +((deadlinesMet / snapshots.length) * 100).toFixed(1) : 100,
      totalRevisions,
      totalEscalations,
      avgScore: evals.length > 0 ? +(evals.reduce((s, e) => s + e.overallScore, 0) / evals.length).toFixed(2) : 0,
      totalMessages: studentMessages,
    },
    prePost: prePostComparison,
    trends,
  };
}


// ═══════════════════════════════════════════════════════════════════════════════
// AGENT WORKFLOWS (Self-Directed Planning)
// ═══════════════════════════════════════════════════════════════════════════════

export async function createAgentWorkflow(data: InsertAgentWorkflow) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(agentWorkflows).values(data).$returningId();
  return result?.id ?? null;
}

export async function getUserWorkflows(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentWorkflows).where(eq(agentWorkflows.userId, userId)).orderBy(desc(agentWorkflows.createdAt));
}

export async function getActiveWorkflow(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(agentWorkflows)
    .where(and(eq(agentWorkflows.userId, userId), eq(agentWorkflows.status, "active")))
    .limit(1);
  return rows[0] ?? null;
}

export async function updateWorkflow(id: number, data: Partial<{ name: string; status: string; steps: any; reasoning: string }>) {
  const db = await getDb();
  if (!db) return;
  await db.update(agentWorkflows).set(data as any).where(eq(agentWorkflows.id, id));
}

// ═══════════════════════════════════════════════════════════════════════════════
// AGENT GOALS (Dynamic Goal Generation)
// ═══════════════════════════════════════════════════════════════════════════════

export async function createAgentGoal(data: InsertAgentGoal) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(agentGoals).values(data).$returningId();
  return result?.id ?? null;
}

export async function getUserGoals(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentGoals).where(eq(agentGoals.userId, userId)).orderBy(desc(agentGoals.createdAt));
}

export async function getActiveGoals(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentGoals)
    .where(and(eq(agentGoals.userId, userId), eq(agentGoals.status, "active")));
}

export async function updateGoal(id: number, data: Partial<{ status: string; progressNotes: any; achievedAt: Date }>) {
  const db = await getDb();
  if (!db) return;
  await db.update(agentGoals).set(data as any).where(eq(agentGoals.id, id));
}

// ═══════════════════════════════════════════════════════════════════════════════
// AGENT RULES (Dynamic Rule Definition)
// ═══════════════════════════════════════════════════════════════════════════════

export async function createAgentRule(data: InsertAgentRule) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(agentRules).values(data).$returningId();
  return result?.id ?? null;
}

export async function getActiveRules(userId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (userId !== undefined) {
    // Get global rules + student-specific rules
    return db.select().from(agentRules)
      .where(and(
        eq(agentRules.status, "active"),
        or(isNull(agentRules.userId), eq(agentRules.userId, userId))
      ))
      .orderBy(desc(agentRules.priority));
  }
  return db.select().from(agentRules)
    .where(eq(agentRules.status, "active"))
    .orderBy(desc(agentRules.priority));
}

export async function getAllRules() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(agentRules).orderBy(desc(agentRules.createdAt));
}

export async function updateRule(id: number, data: Partial<{ status: string; appliedCount: number; lastAppliedAt: Date }>) {
  const db = await getDb();
  if (!db) return;
  await db.update(agentRules).set(data as any).where(eq(agentRules.id, id));
}

export async function incrementRuleApplied(id: number) {
  const db = await getDb();
  if (!db) return;
  const rows = await db.select().from(agentRules).where(eq(agentRules.id, id));
  if (rows[0]) {
    await db.update(agentRules).set({
      appliedCount: (rows[0].appliedCount ?? 0) + 1,
      lastAppliedAt: new Date(),
    }).where(eq(agentRules.id, id));
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLICY OVERRIDES (Agent Consensus Override)
// ═══════════════════════════════════════════════════════════════════════════════

export async function createPolicyOverride(data: InsertPolicyOverride) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.insert(policyOverrides).values(data).$returningId();
  return result?.id ?? null;
}

export async function getUserPolicyOverrides(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(policyOverrides).where(eq(policyOverrides.userId, userId)).orderBy(desc(policyOverrides.createdAt));
}

export async function getRecentPolicyOverrides(limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(policyOverrides).orderBy(desc(policyOverrides.createdAt)).limit(limit);
}
export async function updateOverride(id: number, data: Partial<{ votingAgents: any; consensusReached: boolean; status: string; reasoning: string }>) {
  const db = await getDb();
  if (!db) return;
  await db.update(policyOverrides).set(data as any).where(eq(policyOverrides.id, id));
}
