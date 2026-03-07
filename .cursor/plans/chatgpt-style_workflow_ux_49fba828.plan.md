---
name: ChatGPT-Style Workflow UX
overview: Add ChatGPT-style prompt controls and project navigation, introduce true cancellable AI operations, improve plan-card usability with collapse/copy/fix/manual-edit affordances, and make active system state much more visible.
todos:
  - id: backend-operation-cancellation
    content: Add operation tracking and true cancellation support for chat/generate/review/cascade flows
    status: completed
  - id: message-actions
    content: Add user prompt edit, stop, and copy actions in the chat UI
    status: completed
  - id: manual-stage-edit
    content: Add guarded manual stage JSON editing with validation and re-review/cascade flow
    status: completed
  - id: homepage-project-page
    content: Split homepage and project detail page with back button and project title header
    status: completed
  - id: collapsible-copy-fix
    content: Add collapsible stage sections plus copy and fix actions where appropriate
    status: completed
  - id: skip-stage-warning
    content: Warn before generating later stages without completing prior stages
    status: completed
  - id: activity-visibility
    content: Make the current active operation much more prominent across the UI
    status: completed
  - id: verification
    content: Validate stop/cancel, prompt edit, manual edit, fix flow, navigation, collapse, copy, and stage-skip warnings
    status: completed
isProject: false
---

# ChatGPT-Style Workflow UX + True Stop + Better Stage Controls

## Goal

Add a more ChatGPT-like interaction model: editable user prompts, copy actions, a true stop button, a homepage/project-detail split, collapsible planning sections, explicit fix/warning flows, and more visible system activity without regressing the current planning pipeline.

## Current Constraints

- The app is still effectively a single project workspace rendered by `[frontend/src/App.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/App.tsx)` and `[frontend/src/components/layout/AppShell.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/AppShell.tsx)`.
- Project selection already uses URL query state in `[frontend/src/hooks/useProject.ts](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/hooks/useProject.ts)`, but there is no dedicated homepage vs project page split.
- Message rendering is handled by `[frontend/src/components/chat/MessageList.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/chat/MessageList.tsx)` and `[frontend/src/components/chat/MessageBubble.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/chat/MessageBubble.tsx)`.
- Planning sections are rendered in `[frontend/src/components/layout/PlanPanel.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/PlanPanel.tsx)` using `[frontend/src/components/plan/PlanSectionCard.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/plan/PlanSectionCard.tsx)`, which is the right seam for collapse/copy/fix/manual-edit controls.
- A true stop button does not exist on the backend: long AI work runs inline through `[backend/main.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/main.py)`, `[backend/services/pipeline.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/services/pipeline.py)`, and `[backend/agents/base.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/agents/base.py)`.

## 1. Add Real Operation Tracking + True Stop Support

### Backend operation model

- Extend `[backend/models.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/models.py)` with operation/job metadata:
  - operation ID
  - type (`chat`, `generate`, `review`, `cascade`, `implement`)
  - target project/stage
  - status (`running`, `completed`, `cancel_requested`, `cancelled`, `failed`)
  - timestamps and optional status message
- Decide whether operation state is persisted inside the project JSON or stored in a dedicated lightweight registry. For hackathon scope, a small backend-managed in-memory registry plus project-linked operation IDs is likely enough.

### Cancellation flow

- Add backend API support in `[backend/main.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/main.py)`:
  - operation start/result metadata on long-running endpoints
  - `POST /operations/{id}/cancel` or equivalent project-scoped cancel endpoint
- Thread cancellation checks through `[backend/services/pipeline.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/services/pipeline.py)`:
  - before each LLM call
  - after each LLM call
  - between refinement cycles
  - between cascade stages
- Make `[backend/agents/base.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/agents/base.py)` cancellation-aware so an in-flight model request can stop cleanly and downstream steps do not continue.

## 2. Add ChatGPT-Style Prompt Actions

### Message-level controls

- Update `[frontend/src/components/chat/MessageList.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/chat/MessageList.tsx)` and `[frontend/src/components/chat/MessageBubble.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/chat/MessageBubble.tsx)` to add:
  - copy button
  - edit button on user prompts
  - stop button while an operation triggered by that prompt is still running
- Store enough prompt/operation linkage in `[frontend/src/hooks/useProject.ts](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/hooks/useProject.ts)` to know which user message can be edited/retried and which operation can be stopped.

### Edit-and-rerun flow

- Editing a user prompt should reopen it in the composer, then submit a new backend action that either:
  - creates a replacement message and reruns from that point, or
  - marks the prior assistant response obsolete and appends a fresh run
- Keep the implementation hackathon-friendly by preferring append-and-rerun semantics instead of rewriting immutable history in place.

## 3. Add Manual Edit for Stage Data Without Losing JSON Safety

- Add a manual edit affordance on stage cards in `[frontend/src/components/layout/PlanPanel.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/PlanPanel.tsx)` / `[frontend/src/components/plan/PlanSectionCard.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/plan/PlanSectionCard.tsx)`.
- Since you explicitly want JSON editing available, implement it behind a deliberate, safe UI:
  - readable default card content
  - explicit `Manual edit` action
  - structured pretty JSON editor/textarea with validation
  - save/cancel actions
  - strong validation/error display before submit
- Reuse existing backend alias-safe update flow via `[backend/services/project.py](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/backend/services/project.py)` and the existing review/cascade path after save.

## 4. Split Homepage and Project Detail Page

### Homepage

- Introduce a true homepage in `[frontend/src/App.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/App.tsx)` with a Claude-like welcome layout:
  - greeting (`Hello, <user>.` or a simple generic greeting without auth)
  - recent projects list/grid
  - clear `New project` entry point
- Reuse current project summary fetching from `[frontend/src/hooks/useProject.ts](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/hooks/useProject.ts)` and `[frontend/src/components/layout/ProjectSidebar.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/ProjectSidebar.tsx)`.

### Project page

- Treat `[frontend/src/components/layout/AppShell.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/AppShell.tsx)` as the project detail page.
- Add a page header with:
  - back `<` button to homepage
  - project name at top-left
  - stronger active-operation indicator
- Move current query-param navigation toward a clearer page-level selection model while staying lightweight.

## 5. Improve Plan Card Usability

### Collapsible sections

- Add collapse/expand behavior in `[frontend/src/components/plan/PlanSectionCard.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/plan/PlanSectionCard.tsx)` so every stage and major section can be collapsed.
- Use per-section local UI state unless there is a strong reason to persist it.

### Copy + Fix actions

- Add header actions for copy where useful:
  - stage JSON/manual edit content
  - assistant replies
  - implementation prompt
- Surface `Fix` actions next to displayed issues in `[frontend/src/components/layout/PlanPanel.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/PlanPanel.tsx)` and/or `[frontend/src/components/plan/PlanSectionCard.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/plan/PlanSectionCard.tsx)`:
  - clicking `Fix` should send a targeted refinement request to the backend chat flow using the issue context
  - reuse the existing chat-refinement endpoint instead of inventing a separate fix pipeline

## 6. Warn Before Skipping Stages

- Add guard logic in `[frontend/src/hooks/useProject.ts](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/hooks/useProject.ts)` using `STAGE_ORDER` from `[frontend/src/types/project.ts](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/types/project.ts)`.
- Update `[frontend/src/components/layout/ProgressRail.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/ProgressRail.tsx)` to show a confirmation/warning when generating a later stage before earlier stages are approved.
- Keep the user unblocked, but make the risk explicit and require confirmation.

## 7. Make Current Activity Much More Visible

- Strengthen operation visibility across `[frontend/src/components/layout/AppShell.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/AppShell.tsx)`, `[frontend/src/components/chat/ChatPanel.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/chat/ChatPanel.tsx)`, `[frontend/src/components/layout/ProgressRail.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/layout/ProgressRail.tsx)`, and `[frontend/src/components/common/LoadingSpinner.tsx](/Users/mb/Coding/Hackathon/AnthropicHackathon_03_2026/frontend/src/components/common/LoadingSpinner.tsx)`:
  - show prominent active operation text
  - show which stage is being worked on
  - distinguish sending vs generating vs reviewing vs cascading vs cancelled
  - surface cancellable state clearly while work is running
- If useful, add a small operation banner/timeline above the chat stream.

## Validation

- Start a long-running generate/chat action and confirm the stop button cancels the operation, prevents downstream work, and updates UI state correctly.
- Edit a previous user prompt and rerun from that prompt without corrupting conversation history.
- Manually edit stage JSON through the guarded UI and confirm validation, save, review, and cascade still work.
- Verify homepage vs project-page navigation, including back button and project title.
- Confirm plan cards are collapsible and copy actions exist where expected.
- Trigger an issue and confirm the `Fix` button routes into a meaningful refinement flow.
- Attempt to jump ahead in stages and confirm the warning/confirmation appears.
- Verify current activity is prominent throughout the UI and no stale `Sending`/processing labels remain.
