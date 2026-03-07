# VWE - Virtual Work Environment TODO

## Database & Backend
- [x] Design and push database schema (interviews, tasks, submissions, messages, workspace files, evaluations, student profiles)
- [x] Implement AI agent layer (HR Agent, Manager Agent, Senior Consultant Agent, Client Agent, Policy Agent)
- [x] Build interview tRPC procedures (start, submit answer, complete, get results)
- [x] Build task management tRPC procedures (list, get, create via AI, update status)
- [x] Build workspace file management tRPC procedures (list, read, create, update, delete)
- [x] Build submission workflow tRPC procedures (submit for review, get review results)
- [x] Build rubric-based evaluation tRPC procedures (evaluate submission, get scores)
- [x] Build messaging tRPC procedures (send, list conversations, get messages)
- [x] Build student profile/progress tRPC procedures (get profile, get progress stats)

## Frontend - Core Pages
- [x] Design global theme (dark professional enterprise look) and layout
- [x] Landing page with login and simulation start
- [x] Voice AI Interview screen with transcript and profile display
- [x] Dashboard with role, manager, project, deadline countdown, readiness level
- [x] Virtual Workspace UI (file explorer, file editor, task panel, submission button)
- [x] Task management view with priority, deadlines, completion tracking
- [x] Messaging interface for AI agent communication
- [x] Student profile and progress tracking page

## Integration & Polish
- [x] Wire voice recording and transcription for interview
- [x] Connect AI agents to all evaluation and task generation flows
- [x] Seed sample scenario data (consulting project, initial files, first task)
- [x] End-to-end flow testing
- [x] Write vitest unit tests
- [x] UI polish and responsive design

## Bug Fixes
- [x] Fix invalid hook call in Messages.tsx - trpc.useUtils() called inside onSuccess callback
- [x] Redesign task generation to produce real tasks with pre-populated starter files
- [x] Tasks should have concrete deliverables with acceptance criteria
- [x] Workspace files should be pre-seeded with real starter content (code, data, docs)
- [x] Submission review should read actual file content and evaluate correctness
- [x] Connect tasks to specific workspace files so students know what to edit
- [x] Update frontend workspace to show task-linked files and improved submission flow

## Virtual OS Workspace Redesign
- [x] Desktop-style workspace with wallpaper, taskbar, and window manager
- [x] Draggable/resizable windows for file editor, task panel, file manager
- [x] Taskbar with clock, app launchers, and system tray
- [x] Visual CSV viewer with table rendering (sortable columns, row highlighting)
- [x] Markdown file renderer with proper formatting and preview
- [x] Code editor with syntax highlighting for Python/JS/TS files
- [x] File manager with icon grid view and list view toggle
- [x] Window minimize/maximize/close controls
- [x] Desktop icons for quick access to key apps (Files, Tasks, Messages, Terminal)
- [x] Improved overall visual polish and immersive OS feel

## Engagement & UX Improvements
- [x] Fix Markdown/file scroll in workspace editor windows so full content is readable
- [x] Add restart-as-new-student flow (reset interview, tasks, files, profile)
- [x] Make AI interviewer speak questions aloud using browser TTS (SpeechSynthesis API)
- [x] Improve user engagement: framer-motion animations, scroll-reveal, hover effects
- [x] Add typing/speaking indicators during AI interactions

## Task-Focused Workspace Redesign
- [x] Show only task-linked files in workspace instead of all files
- [x] Make task requirements clearer with structured instructions and action items
- [x] Add specific guidance on what the student needs to work on
- [x] Improve task panel UX with checklist-style requirements

## Agent File Update
- [x] Replace server/agents.ts with user-provided autonomous multi-agent version (David Park as Manager, Sarah Chen as HR, Dr. Alex Rivera as Senior Consultant, James Morrison as Client)
- [x] Fix TypeScript errors (Map iteration, implicit any) in new agents.ts
- [x] Update all hardcoded agent name references across frontend and backend (Sarah Chen → David Park for manager role)

## Agent Activity Dashboard & Decision Log
- [x] Create tRPC procedures for agent profiles, shared state, inter-agent messages, and decision log
- [x] Build Agent Activity Dashboard page with real-time inter-agent communication visualization
- [x] Build Agent Decision Log page showing how agents reason about submissions
- [x] Add routes and navigation links for new pages
- [x] Write vitest tests for new tRPC procedures (11 new tests, 34 total passing)

## File Download/Upload, Code Compiler & PDF Report
- [x] Add file download button for task files in workspace
- [x] Add file upload functionality for task deliverables
- [x] Build code compiler/runner panel in workspace (simulate Python/JS execution via LLM)
- [x] Build PDF scoring report generation from agent evaluations
- [x] Add decision log PDF export from the Decision Log page
- [x] Agents provide structured scoring report on task performance

## Resizable Windows
- [x] Make Task Manager window resizable with drag handles
- [x] Make Editor window resizable with drag handles
- [x] Make File Manager window resizable with drag handles
- [x] Make Terminal/Compiler window resizable with drag handles
- [x] Add visual resize cursors and handles on window edges/corners

## Autonomous Multi-Agent System
- [x] Design and implement Agent Runtime Orchestrator (event routing + action execution)
- [x] Define structured action schema (AgentOutput with actions array)
- [x] Implement HR Agent (InterviewCompleted → CREATE_PROFILE, ASSIGN_INITIAL_LEVEL)
- [x] Implement Senior Consultant / Reviewer Agent (SubmissionCreated → ACCEPT/REQUEST_REVISION/ESCALATE)
- [x] Implement Manager Agent (EscalationTriggered/ReviewCompleted → CREATE_TASK, UPDATE_TASK, SEND_MESSAGE)
- [x] Implement Policy Agent (DeadlineMissed → warnings, enforce revision limits)
- [x] Implement Client Agent (StudentQuestion → SEND_MESSAGE with scenario context)
- [x] Enforce deterministic acceptance rules in runtime (overallScore>=3, correctness>=2, completeness>=2)
- [x] Enforce deterministic escalation rules in runtime (correctness<=1, overallScore<=2, missed deadline, revisionCount>=2)
- [x] Wire event triggers into existing tRPC procedures (submission, interview, deadline)
- [x] Add decision logging and agent action audit trail (DB table + logging)
- [x] Create agent_events DB table for event tracking
- [x] Create agent_actions DB table for action audit trail
- [x] Write tests for orchestrator and agent flows
- [x] Verify full demo flow: Interview → Profile → Task → Submission → Review → Escalation → Manager decision

## Bug Fixes & Orchestrator UI
- [x] Fix HTML nesting error: <p> cannot contain <div> on /workspace page
- [x] Connect orchestrator events/actions to Agent Activity page (show real DB data)
- [x] Connect orchestrator events/actions to Decision Log page (show real DB data)
- [x] Connect orchestrator events/actions to Inter-Agent Communication page
- [x] Build Orchestrator Dashboard UI with event/action audit trail visualization
- [x] Implement deadline checker cron to auto-fire DeadlineMissed events
- [x] Manager agent auto-contacts student on overdue tasks (deduct points, alert)
- [x] Implement inter-agent negotiation for borderline scores (2-3 range)

## Fix Deterministic Dominance Problem
- [x] Redesign authority model: agents are primary decision-makers, policy engine is safety guardrail only
- [x] Policy engine only vetoes extreme cases (score 0-1 auto-reject, score 4 auto-accept) — everything else is agent-decided
- [x] Reviewer agent decides accept/reject for scores 2-3 (no longer "borderline" — this is the normal case)
- [x] Manager agent decides readiness level changes based on holistic assessment, not score thresholds
- [x] Remove deterministic acceptance rules for scores >= 3 (let reviewer decide)
- [x] Remove deterministic escalation for moderate cases (let agents escalate when they judge it necessary)
- [x] Keep safety guardrails only: auto-reject score 0-1, auto-accept score 4, max revision cap
- [x] Update inter-agent negotiation to be the standard flow, not an edge case
- [x] Update tests to reflect new authority boundaries
- [x] Update PRD to accurately describe the hybrid model (AI-governed workflow under deterministic safety)

## Academic Validation Layer
- [x] Design DB schema for assessments (pre/post), reflections, and learning analytics
- [x] Build pre-simulation baseline assessment (self-efficacy, technical confidence, professional readiness)
- [x] Build post-simulation assessment (same instrument + simulation-specific questions)
- [x] Build performance trend tracking engine (score trajectories, time-to-completion, revision rates)
- [x] Build reflection module (structured self-assessment after each task cycle)
- [x] Build learning analytics dashboard with measurable KPIs and trend visualizations
- [x] Define clear KPIs (skill growth delta, time efficiency, autonomy index, revision reduction rate)
- [x] Add pre/post comparison metrics (paired t-test ready data structure)
- [x] Write tRPC procedures for assessments, reflections, and analytics
- [x] Build frontend pages: Pre-Assessment, Post-Assessment, Reflections, Learning Analytics
- [x] Write tests for all academic validation features
- [x] Update PRD with hypothesis, evaluation methodology, KPIs, and user study design

## Full Agent Autonomy Enhancement
- [x] Self-Directed Planning: agents can propose and create new task workflows (not just execute predefined ones)
- [x] Adaptive Workflow Creation: agents can define new event types and modify routing tables at runtime
- [x] Policy Override: agents can override safety guardrails through multi-agent consensus (2-of-3 agreement)
- [x] Dynamic Goal Generation: agents set learning objectives based on student trajectory analysis
- [x] Rule Definition: agents can create, modify, and retire evaluation criteria based on observed patterns
- [x] Agent Memory & Learning: agents adapt their behavior based on accumulated interaction history
- [x] Add new DB tables for agent-created workflows, goals, and policy overrides
- [x] Wire autonomy features into tRPC routers
- [x] Build Autonomy Dashboard UI showing agent-created workflows, goals, and overrides
- [x] Write tests for all autonomy features
- [x] Update PRD to accurately describe boundary-based autonomy model
