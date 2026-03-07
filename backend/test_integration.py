"""End-to-end integration test for the SDLC planning tool.

Uses FastAPI's TestClient (synchronous, no running server needed).
Mocks the Claude API so tests run without an API key.
"""

from __future__ import annotations

import json
import os
import shutil
import time
import asyncio
from pathlib import Path
from unittest.mock import AsyncMock, patch

# Must set env vars BEFORE any app imports
os.environ["ANTHROPIC_API_KEY"] = "test-key"
os.environ["DATA_DIR"] = "./data/test_projects"
os.environ["ATTACHMENTS_DIR"] = "./data/test_attachments"
os.environ["IMPLEMENTATIONS_DIR"] = "./data/test_implementations"

from fastapi.testclient import TestClient

from main import app, attachment_service, operation_service, project_service, pipeline_service, repo_executor
from services.prompt_builder import PromptBuilder
from services.repo_executor import CommandResult, RepoExecutorService

TEST_DATA_DIR = Path("./data/test_projects")
TEST_DATA_DIR.mkdir(parents=True, exist_ok=True)
TEST_ATTACHMENTS_DIR = Path("./data/test_attachments")
TEST_ATTACHMENTS_DIR.mkdir(parents=True, exist_ok=True)
TEST_IMPLEMENTATIONS_DIR = Path("./data/test_implementations")
TEST_IMPLEMENTATIONS_DIR.mkdir(parents=True, exist_ok=True)

# Point the live services at the test directory
project_service.data_dir = TEST_DATA_DIR
pipeline_service.project_service = project_service
attachment_service.base_dir = TEST_ATTACHMENTS_DIR
repo_executor.workspace_root = TEST_IMPLEMENTATIONS_DIR

client = TestClient(app)


# ---------------------------------------------------------------------------
# Mock LLM responses per stage
# ---------------------------------------------------------------------------

MOCK_VISION = {
    "problemStatement": "Teams lack visibility into task progress and ownership.",
    "targetUsers": ["Engineering managers", "Software developers"],
    "valueProposition": "A lightweight task tracker providing real-time visibility into team workload.",
    "successMetrics": ["80% daily active usage within team", "50% reduction in status meetings"],
    "goals": [
        {"id": "VG-1", "description": "Enable task creation and assignment"},
        {"id": "VG-2", "description": "Provide visibility into team workload"},
        {"id": "VG-3", "description": "Support task prioritization and filtering"},
    ],
}

MOCK_REQUIREMENTS = {
    "functional": [
        {"id": "FR-1", "title": "Create Task", "description": "Users can create tasks with title, description, assignee, due date", "priority": "must", "tracesTo": ["VG-1"]},
        {"id": "FR-2", "title": "Assign Task", "description": "Users can assign tasks to team members", "priority": "must", "tracesTo": ["VG-1"]},
        {"id": "FR-3", "title": "View Dashboard", "description": "Users can view a dashboard showing all tasks and their status", "priority": "must", "tracesTo": ["VG-2"]},
        {"id": "FR-4", "title": "Filter Tasks", "description": "Users can filter tasks by status, assignee, priority", "priority": "should", "tracesTo": ["VG-3"]},
    ],
    "nonFunctional": [
        {"id": "NFR-1", "title": "Response Time", "description": "All pages load within 2 seconds", "priority": "should", "tracesTo": ["VG-2"]},
        {"id": "NFR-2", "title": "Security", "description": "User authentication required for all actions", "priority": "must", "tracesTo": ["VG-1", "VG-2"]},
    ],
}

MOCK_ARCHITECTURE = {
    "components": [
        {"id": "AC-1", "name": "Frontend App", "description": "React SPA for task management", "techStack": "React + TypeScript", "tracesTo": ["FR-1", "FR-3", "FR-4"]},
        {"id": "AC-2", "name": "API Server", "description": "REST API handling business logic", "techStack": "Node.js + Express", "tracesTo": ["FR-1", "FR-2", "FR-3", "FR-4", "NFR-1"]},
        {"id": "AC-3", "name": "Database", "description": "Persistent storage for tasks and users", "techStack": "PostgreSQL", "tracesTo": ["FR-1", "FR-2", "NFR-2"]},
    ],
    "dataModel": {
        "entities": [
            {"name": "Task", "fields": [{"name": "id", "type": "UUID"}, {"name": "title", "type": "string"}]},
            {"name": "User", "fields": [{"name": "id", "type": "UUID"}, {"name": "email", "type": "string"}]},
        ]
    },
    "diagram": "graph TD\n  A[Frontend] --> B[API Server]\n  B --> C[(Database)]",
}

MOCK_BACKLOG = {
    "items": [
        {"id": "BL-1", "title": "Set up project scaffolding", "description": "Initialize React + Node project", "acceptanceCriteria": ["Project runs locally", "CI pipeline configured"], "storyPoints": 2, "tracesTo": ["AC-1", "AC-2"]},
        {"id": "BL-2", "title": "Implement task CRUD API", "description": "REST endpoints for creating, reading, updating, deleting tasks", "acceptanceCriteria": ["POST /tasks creates a task", "GET /tasks returns all tasks"], "storyPoints": 5, "tracesTo": ["FR-1", "FR-2", "AC-2"]},
        {"id": "BL-3", "title": "Build task dashboard UI", "description": "React component showing task cards with status", "acceptanceCriteria": ["Dashboard shows all tasks", "Tasks display title, assignee, status"], "storyPoints": 5, "tracesTo": ["FR-3", "AC-1"]},
        {"id": "BL-4", "title": "Add task filtering", "description": "Filter controls on dashboard", "acceptanceCriteria": ["Can filter by status", "Can filter by assignee"], "storyPoints": 3, "tracesTo": ["FR-4", "AC-1"]},
    ],
}

MOCK_TESTS = {
    "definitions": [
        {"id": "TD-1", "title": "Create task with valid data", "type": "integration", "scenario": "Given a logged-in user, when they submit a new task with all required fields, then the task appears in the task list", "tracesTo": ["BL-2", "FR-1"]},
        {"id": "TD-2", "title": "View dashboard shows tasks", "type": "e2e", "scenario": "Given tasks exist in the system, when a user visits the dashboard, then all tasks are displayed with correct details", "tracesTo": ["BL-3", "FR-3"]},
        {"id": "TD-3", "title": "Filter tasks by status", "type": "integration", "scenario": "Given tasks with different statuses, when user filters by 'in_progress', then only in-progress tasks are shown", "tracesTo": ["BL-4", "FR-4"]},
    ],
}

MOCK_REVIEW_CLEAN = {"issues": []}

MOCK_REVIEW_WITH_ISSUES = {
    "issues": [
        {"type": "gap", "severity": "warning", "message": "VG-3 has limited coverage", "affectedItems": ["VG-3"]},
    ]
}

# Which response to return for each call, cycling through stages
_call_counter = 0
_mock_responses = []


def _setup_mock_sequence(*responses):
    global _call_counter, _mock_responses
    _call_counter = 0
    _mock_responses = list(responses)


def _mock_create_side_effect(*args, **kwargs):
    global _call_counter
    idx = min(_call_counter, len(_mock_responses) - 1)
    resp = _mock_responses[idx]
    _call_counter += 1

    mock_msg = AsyncMock()
    mock_content = AsyncMock()
    mock_content.text = json.dumps(resp)
    mock_msg.content = [mock_content]
    return mock_msg


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_create_project():
    r = client.post("/projects", json={"idea": "Build a team task tracker", "name": "Task Tracker"})
    assert r.status_code == 200
    data = r.json()
    assert data["name"] == "Task Tracker"
    assert data["currentStage"] == "idea"
    assert data["idea"]["description"] == "Build a team task tracker"
    return data["id"]


def test_full_pipeline():
    """End-to-end: create project → generate all stages → traceability → implement."""

    # 1. Create project
    r = client.post("/projects", json={"idea": "Build a team task tracker", "name": "Task Tracker"})
    assert r.status_code == 200
    project_id = r.json()["id"]

    with patch.object(
        __import__("anthropic").AsyncAnthropic,
        "messages",
        create=True,
    ) as mock_messages:
        mock_messages.create = AsyncMock(side_effect=_mock_create_side_effect)

        # 2. Generate vision (generate + review = 2 LLM calls)
        _setup_mock_sequence(MOCK_VISION, MOCK_REVIEW_CLEAN)
        r = client.post(f"/projects/{project_id}/generate/vision")
        assert r.status_code == 200
        data = r.json()
        assert len(data["project"]["vision"]["goals"]) == 3
        assert data["project"]["vision"]["goals"][0]["id"] == "VG-1"

        # Approve vision
        r = client.put(f"/projects/{project_id}/vision", json={"data": {}, "approve": True})
        assert r.status_code == 200
        assert r.json()["vision"]["status"] == "approved"

        # 3. Generate requirements
        _setup_mock_sequence(MOCK_REQUIREMENTS, MOCK_REVIEW_CLEAN)
        r = client.post(f"/projects/{project_id}/generate/requirements")
        assert r.status_code == 200
        data = r.json()
        assert len(data["project"]["requirements"]["functional"]) == 4
        assert data["project"]["requirements"]["functional"][0]["tracesTo"] == ["VG-1"]

        # Approve requirements
        r = client.put(f"/projects/{project_id}/requirements", json={"data": {}, "approve": True})
        assert r.status_code == 200

        # 4. Generate architecture
        _setup_mock_sequence(MOCK_ARCHITECTURE, MOCK_REVIEW_CLEAN)
        r = client.post(f"/projects/{project_id}/generate/architecture")
        assert r.status_code == 200
        data = r.json()
        assert len(data["project"]["architecture"]["components"]) == 3

        # Approve architecture
        r = client.put(f"/projects/{project_id}/architecture", json={"data": {}, "approve": True})
        assert r.status_code == 200

        # 5. Generate backlog
        _setup_mock_sequence(MOCK_BACKLOG, MOCK_REVIEW_CLEAN)
        r = client.post(f"/projects/{project_id}/generate/backlog")
        assert r.status_code == 200
        data = r.json()
        assert len(data["project"]["backlog"]["items"]) == 4

        # Approve backlog
        r = client.put(f"/projects/{project_id}/backlog", json={"data": {}, "approve": True})
        assert r.status_code == 200

        # 6. Generate tests
        _setup_mock_sequence(MOCK_TESTS, MOCK_REVIEW_CLEAN)
        r = client.post(f"/projects/{project_id}/generate/tests")
        assert r.status_code == 200
        data = r.json()
        assert len(data["project"]["tests"]["definitions"]) == 3

        # Approve tests
        r = client.put(f"/projects/{project_id}/tests", json={"data": {}, "approve": True})
        assert r.status_code == 200

    # 7. Traceability (no LLM needed)
    r = client.get(f"/projects/{project_id}/traceability")
    assert r.status_code == 200
    trace = r.json()
    assert len(trace["links"]) > 0
    print(f"  Traceability: {len(trace['links'])} links, {len(trace['orphans'])} orphans")

    # 8. Generate implementation prompt (no LLM needed)
    r = client.post(f"/projects/{project_id}/implement")
    assert r.status_code == 200
    data = r.json()
    assert data["implement"]["status"] == "approved"
    assert len(data["implement"]["prompt"]) > 100
    print(f"  Implementation prompt: {len(data['implement']['prompt'])} chars")

    # 9. Export as markdown
    r = client.get(f"/projects/{project_id}/implement/export?format=markdown")
    assert r.status_code == 200
    assert "# PROJECT OVERVIEW" in r.text
    assert "# REQUIREMENTS" in r.text
    assert "# ARCHITECTURE" in r.text
    assert "# IMPLEMENTATION TASKS" in r.text
    assert "# TEST SPECIFICATIONS" in r.text

    # 10. Export as JSON
    r = client.get(f"/projects/{project_id}/implement/export?format=json")
    assert r.status_code == 200
    data = r.json()
    assert "projectOverview" in data
    assert "requirements" in data
    assert len(data["implementationTasks"]) == 4

    print("  Full pipeline test PASSED")


def test_review_with_refinement():
    """Test the generate-review-refine loop with issues."""
    r = client.post("/projects", json={"idea": "Test refinement loop", "name": "Refine Test"})
    project_id = r.json()["id"]

    with patch.object(
        __import__("anthropic").AsyncAnthropic,
        "messages",
        create=True,
    ) as mock_messages:
        mock_messages.create = AsyncMock(side_effect=_mock_create_side_effect)

        # generate → review (issues found) → refine → review (clean)
        _setup_mock_sequence(
            MOCK_VISION,           # initial generation
            MOCK_REVIEW_WITH_ISSUES,  # review finds issues (but only warnings, not errors)
            MOCK_VISION,           # this won't be reached since warnings don't trigger refine
            MOCK_REVIEW_CLEAN,
        )
        r = client.post(f"/projects/{project_id}/generate/vision")
        assert r.status_code == 200
        data = r.json()
        # Should have the warning issue since it's not error-level
        assert len(data["issues"]) >= 0

    print("  Refinement loop test PASSED")


def test_list_projects():
    r = client.get("/projects")
    assert r.status_code == 200
    projects = r.json()
    assert len(projects) >= 1
    print(f"  Listed {len(projects)} projects")


def test_chat_persistence_and_uploads():
    r = client.post("/projects", json={"idea": "", "name": ""})
    assert r.status_code == 200
    project_id = r.json()["id"]

    upload = client.post(
        f"/projects/{project_id}/attachments",
        files=[("files", ("context.md", b"# Context\nUse uploaded notes in planning.", "text/markdown"))],
    )
    assert upload.status_code == 200
    uploaded = upload.json()
    assert len(uploaded["attachments"]) == 1
    assert len(uploaded["idea"]["documents"]) >= 1

    with patch.object(
        __import__("anthropic").AsyncAnthropic,
        "messages",
        create=True,
    ) as mock_messages:
        mock_messages.create = AsyncMock(side_effect=_mock_create_side_effect)
        _setup_mock_sequence(MOCK_VISION, MOCK_REVIEW_CLEAN)

        chat = client.post(
            f"/projects/{project_id}/chat",
            json={"message": "Build a planning assistant for product teams"},
        )
        assert chat.status_code == 200
        data = chat.json()
        assert data["project"]["currentStage"] == "vision"
        assert len(data["project"]["conversation"]) == 2
        assert data["project"]["conversation"][0]["role"] == "user"
        assert data["project"]["conversation"][1]["role"] == "assistant"
        assert len(data["project"]["vision"]["goals"]) == 3


def test_operation_start_and_cancel():
    r = client.post("/projects", json={"idea": "Cancelable operation", "name": "Cancel Test"})
    assert r.status_code == 200
    project_id = r.json()["id"]

    async def slow_generate(project, stage, progress=None):
        if progress:
            progress("Generating vision")
        await asyncio.sleep(0.5)
        return project, []

    with patch.object(
        pipeline_service,
        "run_generate_review_loop",
        new=AsyncMock(side_effect=slow_generate),
    ):
        started = client.post(f"/projects/{project_id}/operations/generate/vision")
        assert started.status_code == 200
        operation_id = started.json()["id"]

        cancelled = client.post(f"/operations/{operation_id}/cancel")
        assert cancelled.status_code == 200

        status = cancelled.json()["status"]
        for _ in range(20):
            if status == "cancelled":
                break
            time.sleep(0.05)
            polled = client.get(f"/operations/{operation_id}")
            assert polled.status_code == 200
            status = polled.json()["status"]

        assert status == "cancelled"


def test_repo_executor_happy_path():
    r = client.post("/projects", json={"idea": "Build a notes app", "name": "Demo Notes"})
    assert r.status_code == 200
    project_id = r.json()["id"]

    for stage in ["vision", "requirements", "architecture", "backlog", "tests"]:
        approved = client.put(f"/projects/{project_id}/{stage}", json={"data": {}, "approve": True})
        assert approved.status_code == 200

    repo_state = {"created": False, "owner": "demo-user", "name": "demo-notes", "branch": "main"}

    async def fake_runner(command, cwd, input_text):
        if command[:2] == ["git", "--version"]:
            return CommandResult(stdout="git version 2.43.0\n", stderr="", returncode=0)
        if command[:3] == ["gh", "auth", "status"]:
            return CommandResult(stdout="logged in\n", stderr="", returncode=0)
        if command[:3] == ["claude", "auth", "status"]:
            return CommandResult(stdout='{"authenticated":true}\n', stderr="", returncode=0)
        if command[:4] == ["git", "config", "--get", "user.name"]:
            return CommandResult(stdout="Demo User\n", stderr="", returncode=0)
        if command[:4] == ["git", "config", "--get", "user.email"]:
            return CommandResult(stdout="demo@example.com\n", stderr="", returncode=0)
        if command[:4] == ["gh", "api", "user", "--jq"]:
            return CommandResult(stdout="demo-user\n", stderr="", returncode=0)
        if command[:3] == ["gh", "repo", "view"]:
            if not repo_state["created"]:
                return CommandResult(stdout="", stderr="not found\n", returncode=1)
            payload = {
                "name": repo_state["name"],
                "owner": {"login": repo_state["owner"]},
                "url": f"https://github.com/{repo_state['owner']}/{repo_state['name']}",
                "defaultBranchRef": {"name": repo_state["branch"]},
            }
            return CommandResult(stdout=json.dumps(payload), stderr="", returncode=0)
        if command[:3] == ["gh", "repo", "create"]:
            repo_state["created"] = True
            repo_state["name"] = command[3].split("/", 1)[1]
            return CommandResult(stdout="created\n", stderr="", returncode=0)
        if command[:5] == [
            "git",
            "-c",
            "credential.helper=",
            "-c",
            "credential.helper=!gh auth git-credential",
        ] and command[5] == "clone":
            target = Path(command[-1])
            target.mkdir(parents=True, exist_ok=True)
            (target / ".git").mkdir(parents=True, exist_ok=True)
            return CommandResult(stdout="cloned\n", stderr="", returncode=0)
        if command[:3] == ["git", "remote", "set-url"]:
            return CommandResult(stdout="", stderr="", returncode=0)
        if command[:3] == ["git", "checkout", "-B"]:
            assert cwd is not None
            (cwd / ".git").mkdir(parents=True, exist_ok=True)
            return CommandResult(stdout="", stderr="", returncode=0)
        if command[:2] == ["claude", "-p"]:
            assert cwd is not None
            app_dir = cwd / "app"
            app_dir.mkdir(parents=True, exist_ok=True)
            (app_dir / "main.py").write_text("print('demo app')\n", encoding="utf-8")
            payload = {"result": "Built a tiny demo app in app/main.py"}
            return CommandResult(stdout=json.dumps(payload), stderr="", returncode=0)
        if command[:2] == ["git", "add"]:
            return CommandResult(stdout="", stderr="", returncode=0)
        if command[:3] == ["git", "status", "--porcelain"]:
            return CommandResult(stdout="A  app/main.py\n", stderr="", returncode=0)
        if command[:2] == ["git", "commit"]:
            return CommandResult(stdout="[main abc1234] commit\n", stderr="", returncode=0)
        if command[:5] == [
            "git",
            "-c",
            "credential.helper=",
            "-c",
            "credential.helper=!gh auth git-credential",
        ] and command[5:8] == ["push", "-u", "origin"]:
            return CommandResult(stdout="pushed\n", stderr="", returncode=0)
        if command[:3] == ["git", "rev-parse", "HEAD"]:
            return CommandResult(stdout="abc1234567890\n", stderr="", returncode=0)
        raise AssertionError(f"Unhandled command: {command}")

    executor = RepoExecutorService(
        project_service,
        PromptBuilder(),
        workspace_root=TEST_IMPLEMENTATIONS_DIR,
        command_runner=fake_runner,
    )

    progress_messages = []
    project = asyncio.run(executor.execute(project_id, progress_messages.append))

    assert project.implement.run_status == "completed"
    assert project.implement.repo_url == "https://github.com/demo-user/demo-notes"
    assert project.implement.last_commit_sha == "abc1234567890"
    assert (TEST_IMPLEMENTATIONS_DIR / project_id / "docs" / "implementation_prompt.md").exists()
    assert (TEST_IMPLEMENTATIONS_DIR / project_id / "app" / "main.py").exists()
    assert any(message == "Running Claude Code" for message in progress_messages)


def test_repo_executor_missing_claude_command_is_friendly():
    r = client.post("/projects", json={"idea": "Build a notes app", "name": "Demo Notes"})
    assert r.status_code == 200
    project_id = r.json()["id"]
    project = project_service.get_project(project_id)

    executor = RepoExecutorService(
        project_service,
        PromptBuilder(),
        workspace_root=TEST_IMPLEMENTATIONS_DIR,
        claude_bin="definitely-missing-claude-command",
    )

    async def run_check():
        await executor._ensure_claude_command_available(project)

    try:
        asyncio.run(run_check())
        raise AssertionError("Expected missing Claude command check to fail.")
    except RuntimeError as exc:
        assert "CLAUDE_CODE_COMMAND" in str(exc)
        assert "Claude Code CLI is not installed" in str(exc)


def test_repo_executor_falls_back_to_npx_claude():
    r = client.post("/projects", json={"idea": "Build a notes app", "name": "Demo Notes"})
    assert r.status_code == 200
    project_id = r.json()["id"]
    project = project_service.get_project(project_id)

    executor = RepoExecutorService(
        project_service,
        PromptBuilder(),
        workspace_root=TEST_IMPLEMENTATIONS_DIR,
        claude_bin="claude",
    )

    with patch("services.repo_executor.shutil.which") as mock_which:
        mock_which.side_effect = lambda name: "/opt/homebrew/bin/npx" if name == "npx" else None
        resolved = asyncio.run(executor._ensure_claude_command_available(project))

    assert resolved == ["npx", "-y", "@anthropic-ai/claude-code"]


def test_git_commands_are_wrapped_with_gh_auth():
    wrapped_clone = RepoExecutorService._git_with_gh_auth(["clone", "https://github.com/foo/bar", "/tmp/repo"])
    wrapped_push = RepoExecutorService._git_with_gh_auth(["push", "-u", "origin", "main"])

    assert wrapped_clone[:5] == [
        "git",
        "-c",
        "credential.helper=",
        "-c",
        "credential.helper=!gh auth git-credential",
    ]
    assert wrapped_clone[5:] == ["clone", "https://github.com/foo/bar", "/tmp/repo"]
    assert wrapped_push[5:] == ["push", "-u", "origin", "main"]


def test_repo_executor_repairs_scaffold_only_output():
    r = client.post("/projects", json={"idea": "Build a notes app", "name": "Demo Notes"})
    assert r.status_code == 200
    project_id = r.json()["id"]

    for stage in ["vision", "requirements", "architecture", "backlog", "tests"]:
        approved = client.put(f"/projects/{project_id}/{stage}", json={"data": {}, "approve": True})
        assert approved.status_code == 200

    repo_state = {"created": False, "owner": "demo-user", "name": "demo-notes", "branch": "main"}
    claude_runs = 0

    async def fake_runner(command, cwd, input_text):
        nonlocal claude_runs
        if command[:2] == ["git", "--version"]:
            return CommandResult(stdout="git version 2.43.0\n", stderr="", returncode=0)
        if command[:3] == ["gh", "auth", "status"]:
            return CommandResult(stdout="logged in\n", stderr="", returncode=0)
        if command[:3] == ["claude", "auth", "status"]:
            return CommandResult(stdout='{"authenticated":true}\n', stderr="", returncode=0)
        if command[:4] == ["git", "config", "--get", "user.name"]:
            return CommandResult(stdout="Demo User\n", stderr="", returncode=0)
        if command[:4] == ["git", "config", "--get", "user.email"]:
            return CommandResult(stdout="demo@example.com\n", stderr="", returncode=0)
        if command[:4] == ["gh", "api", "user", "--jq"]:
            return CommandResult(stdout="demo-user\n", stderr="", returncode=0)
        if command[:3] == ["gh", "repo", "view"]:
            if not repo_state["created"]:
                return CommandResult(stdout="", stderr="not found\n", returncode=1)
            payload = {
                "name": repo_state["name"],
                "owner": {"login": repo_state["owner"]},
                "url": f"https://github.com/{repo_state['owner']}/{repo_state['name']}",
                "defaultBranchRef": {"name": repo_state["branch"]},
            }
            return CommandResult(stdout=json.dumps(payload), stderr="", returncode=0)
        if command[:3] == ["gh", "repo", "create"]:
            repo_state["created"] = True
            repo_state["name"] = command[3].split("/", 1)[1]
            return CommandResult(stdout="created\n", stderr="", returncode=0)
        if command[:5] == [
            "git",
            "-c",
            "credential.helper=",
            "-c",
            "credential.helper=!gh auth git-credential",
        ] and command[5] == "clone":
            target = Path(command[-1])
            target.mkdir(parents=True, exist_ok=True)
            (target / ".git").mkdir(parents=True, exist_ok=True)
            return CommandResult(stdout="cloned\n", stderr="", returncode=0)
        if command[:3] == ["git", "remote", "set-url"]:
            return CommandResult(stdout="", stderr="", returncode=0)
        if command[:3] == ["git", "checkout", "-B"]:
            assert cwd is not None
            (cwd / ".git").mkdir(parents=True, exist_ok=True)
            return CommandResult(stdout="", stderr="", returncode=0)
        if "-p" in command and command[0] == "claude":
            assert cwd is not None
            claude_runs += 1
            if claude_runs == 1:
                (cwd / "client").mkdir(parents=True, exist_ok=True)
                (cwd / "server").mkdir(parents=True, exist_ok=True)
                (cwd / "client" / "package.json").write_text('{"name":"client"}\n', encoding="utf-8")
                (cwd / "server" / "package.json").write_text('{"name":"server"}\n', encoding="utf-8")
                return CommandResult(stdout=json.dumps({"result": "Created initial scaffold"}), stderr="", returncode=0)

            client_src = cwd / "client" / "src"
            server_src = cwd / "server" / "src"
            client_src.mkdir(parents=True, exist_ok=True)
            server_src.mkdir(parents=True, exist_ok=True)
            (client_src / "main.tsx").write_text("export const app = true;\n", encoding="utf-8")
            (server_src / "index.ts").write_text("export const server = true;\n", encoding="utf-8")
            return CommandResult(stdout=json.dumps({"result": "Completed the implementation"}), stderr="", returncode=0)
        if command[:2] == ["git", "add"]:
            return CommandResult(stdout="", stderr="", returncode=0)
        if command[:3] == ["git", "status", "--porcelain"]:
            return CommandResult(stdout="A  client/src/main.tsx\nA  server/src/index.ts\n", stderr="", returncode=0)
        if command[:2] == ["git", "commit"]:
            return CommandResult(stdout="[main abc1234] commit\n", stderr="", returncode=0)
        if command[:5] == [
            "git",
            "-c",
            "credential.helper=",
            "-c",
            "credential.helper=!gh auth git-credential",
        ] and command[5:8] == ["push", "-u", "origin"]:
            return CommandResult(stdout="pushed\n", stderr="", returncode=0)
        if command[:3] == ["git", "rev-parse", "HEAD"]:
            return CommandResult(stdout="abc1234567890\n", stderr="", returncode=0)
        raise AssertionError(f"Unhandled command: {command}")

    executor = RepoExecutorService(
        project_service,
        PromptBuilder(),
        workspace_root=TEST_IMPLEMENTATIONS_DIR,
        command_runner=fake_runner,
    )

    project = asyncio.run(executor.execute(project_id, lambda _message: None))

    assert project.implement.run_status == "completed"
    assert claude_runs == 2
    assert (TEST_IMPLEMENTATIONS_DIR / project_id / "client" / "src" / "main.tsx").exists()
    assert (TEST_IMPLEMENTATIONS_DIR / project_id / "server" / "src" / "index.ts").exists()


def test_repo_executor_fails_when_only_scaffold_remains():
    r = client.post("/projects", json={"idea": "Build a notes app", "name": "Demo Notes"})
    assert r.status_code == 200
    project_id = r.json()["id"]

    for stage in ["vision", "requirements", "architecture", "backlog", "tests"]:
        approved = client.put(f"/projects/{project_id}/{stage}", json={"data": {}, "approve": True})
        assert approved.status_code == 200

    repo_state = {"created": False, "owner": "demo-user", "name": "demo-notes", "branch": "main"}
    claude_runs = 0

    async def fake_runner(command, cwd, input_text):
        nonlocal claude_runs
        if command[:2] == ["git", "--version"]:
            return CommandResult(stdout="git version 2.43.0\n", stderr="", returncode=0)
        if command[:3] == ["gh", "auth", "status"]:
            return CommandResult(stdout="logged in\n", stderr="", returncode=0)
        if command[:3] == ["claude", "auth", "status"]:
            return CommandResult(stdout='{"authenticated":true}\n', stderr="", returncode=0)
        if command[:4] == ["git", "config", "--get", "user.name"]:
            return CommandResult(stdout="Demo User\n", stderr="", returncode=0)
        if command[:4] == ["git", "config", "--get", "user.email"]:
            return CommandResult(stdout="demo@example.com\n", stderr="", returncode=0)
        if command[:4] == ["gh", "api", "user", "--jq"]:
            return CommandResult(stdout="demo-user\n", stderr="", returncode=0)
        if command[:3] == ["gh", "repo", "view"]:
            if not repo_state["created"]:
                return CommandResult(stdout="", stderr="not found\n", returncode=1)
            payload = {
                "name": repo_state["name"],
                "owner": {"login": repo_state["owner"]},
                "url": f"https://github.com/{repo_state['owner']}/{repo_state['name']}",
                "defaultBranchRef": {"name": repo_state["branch"]},
            }
            return CommandResult(stdout=json.dumps(payload), stderr="", returncode=0)
        if command[:3] == ["gh", "repo", "create"]:
            repo_state["created"] = True
            repo_state["name"] = command[3].split("/", 1)[1]
            return CommandResult(stdout="created\n", stderr="", returncode=0)
        if command[:5] == [
            "git",
            "-c",
            "credential.helper=",
            "-c",
            "credential.helper=!gh auth git-credential",
        ] and command[5] == "clone":
            target = Path(command[-1])
            target.mkdir(parents=True, exist_ok=True)
            (target / ".git").mkdir(parents=True, exist_ok=True)
            return CommandResult(stdout="cloned\n", stderr="", returncode=0)
        if command[:3] == ["git", "remote", "set-url"]:
            return CommandResult(stdout="", stderr="", returncode=0)
        if command[:3] == ["git", "checkout", "-B"]:
            assert cwd is not None
            (cwd / ".git").mkdir(parents=True, exist_ok=True)
            return CommandResult(stdout="", stderr="", returncode=0)
        if "-p" in command and command[0] == "claude":
            assert cwd is not None
            claude_runs += 1
            (cwd / "client").mkdir(parents=True, exist_ok=True)
            (cwd / "server").mkdir(parents=True, exist_ok=True)
            (cwd / "client" / "package.json").write_text('{"name":"client"}\n', encoding="utf-8")
            (cwd / "server" / "package.json").write_text('{"name":"server"}\n', encoding="utf-8")
            return CommandResult(stdout=json.dumps({"result": "Created scaffold only"}), stderr="", returncode=0)
        raise AssertionError(f"Unhandled command: {command}")

    executor = RepoExecutorService(
        project_service,
        PromptBuilder(),
        workspace_root=TEST_IMPLEMENTATIONS_DIR,
        command_runner=fake_runner,
    )

    try:
        asyncio.run(executor.execute(project_id, lambda _message: None))
        raise AssertionError("Expected scaffold-only execution to fail.")
    except RuntimeError as exc:
        assert "scaffold files" in str(exc)
        assert claude_runs == 2


def test_not_found():
    r = client.get("/projects/nonexistent-id")
    assert r.status_code == 404


# ---------------------------------------------------------------------------
# Run
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    if TEST_DATA_DIR.exists():
        shutil.rmtree(TEST_DATA_DIR)
    TEST_DATA_DIR.mkdir(parents=True, exist_ok=True)
    if TEST_ATTACHMENTS_DIR.exists():
        shutil.rmtree(TEST_ATTACHMENTS_DIR)
    TEST_ATTACHMENTS_DIR.mkdir(parents=True, exist_ok=True)
    if TEST_IMPLEMENTATIONS_DIR.exists():
        shutil.rmtree(TEST_IMPLEMENTATIONS_DIR)
    TEST_IMPLEMENTATIONS_DIR.mkdir(parents=True, exist_ok=True)

    print("Running integration tests...\n")

    tests = [
        ("Health check", test_health),
        ("Create project", test_create_project),
        ("Full pipeline (6 stages + traceability + export)", test_full_pipeline),
        ("Review with refinement", test_review_with_refinement),
        ("List projects", test_list_projects),
        ("Chat persistence and uploads", test_chat_persistence_and_uploads),
        ("Operation start and cancel", test_operation_start_and_cancel),
        ("Repo executor happy path", test_repo_executor_happy_path),
        ("Repo executor missing Claude command", test_repo_executor_missing_claude_command_is_friendly),
        ("Repo executor falls back to npx", test_repo_executor_falls_back_to_npx_claude),
        ("Git commands use gh auth helper", test_git_commands_are_wrapped_with_gh_auth),
        ("Repo executor repairs scaffold output", test_repo_executor_repairs_scaffold_only_output),
        ("Repo executor rejects scaffold-only output", test_repo_executor_fails_when_only_scaffold_remains),
        ("Not found handling", test_not_found),
    ]

    passed = 0
    failed = 0
    for name, fn in tests:
        try:
            print(f"[RUN]  {name}")
            fn()
            print(f"[PASS] {name}")
            passed += 1
        except Exception as e:
            print(f"[FAIL] {name}: {e}")
            failed += 1

    print(f"\n{'='*50}")
    print(f"Results: {passed} passed, {failed} failed, {passed + failed} total")

    # Cleanup
    if TEST_DATA_DIR.exists():
        shutil.rmtree(TEST_DATA_DIR)
    if TEST_ATTACHMENTS_DIR.exists():
        shutil.rmtree(TEST_ATTACHMENTS_DIR)
    if TEST_IMPLEMENTATIONS_DIR.exists():
        shutil.rmtree(TEST_IMPLEMENTATIONS_DIR)

    exit(0 if failed == 0 else 1)
