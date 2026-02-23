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
