from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class Stage(str, Enum):
    IDEA = "idea"
    VISION = "vision"
    REQUIREMENTS = "requirements"
    ARCHITECTURE = "architecture"
    BACKLOG = "backlog"
    TESTS = "tests"
    IMPLEMENT = "implement"


class StageStatus(str, Enum):
    DRAFT = "draft"
    IN_REVIEW = "in_review"
    APPROVED = "approved"


class OperationType(str, Enum):
    CHAT = "chat"
    GENERATE = "generate"
    REVIEW = "review"
    CASCADE = "cascade"
    IMPLEMENT = "implement"
    FIX = "fix"
    SAVE_STAGE = "save_stage"


class OperationStatus(str, Enum):
    RUNNING = "running"
    COMPLETED = "completed"
    CANCEL_REQUESTED = "cancel_requested"
    CANCELLED = "cancelled"
    FAILED = "failed"


class ImplementRunStatus(str, Enum):
    IDLE = "idle"
    RUNNING = "running"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    FAILED = "failed"


class ReviewIssueType(str, Enum):
    GAP = "gap"
    CONFLICT = "conflict"
    REDUNDANCY = "redundancy"
    ALIGNMENT = "alignment"


class ReviewIssueSeverity(str, Enum):
    ERROR = "error"
    WARNING = "warning"
    INFO = "info"


STAGE_ORDER: list[Stage] = [
    Stage.IDEA,
    Stage.VISION,
    Stage.REQUIREMENTS,
    Stage.ARCHITECTURE,
    Stage.BACKLOG,
    Stage.TESTS,
    Stage.IMPLEMENT,
]


# ---------------------------------------------------------------------------
# Review Issue (shared across all stages)
# ---------------------------------------------------------------------------

class ReviewIssue(BaseModel):
    type: ReviewIssueType
    severity: ReviewIssueSeverity
    message: str
    affected_items: list[str] = Field(default_factory=list, alias="affectedItems")

    model_config = {"populate_by_name": True}


# ---------------------------------------------------------------------------
# Item models (each with ID + tracesTo)
# ---------------------------------------------------------------------------

class VisionGoal(BaseModel):
    id: str  # VG-n
    description: str


class FunctionalRequirement(BaseModel):
    id: str  # FR-n
    title: str
    description: str
    priority: str = "must"  # must / should / could / won't
    traces_to: list[str] = Field(default_factory=list, alias="tracesTo")

    model_config = {"populate_by_name": True}


class NonFunctionalRequirement(BaseModel):
    id: str  # NFR-n
    title: str
    description: str
    priority: str = "should"
    traces_to: list[str] = Field(default_factory=list, alias="tracesTo")

    model_config = {"populate_by_name": True}


class ArchitectureComponent(BaseModel):
    id: str  # AC-n
    name: str
    description: str
    tech_stack: str = Field(default="", alias="techStack")
    traces_to: list[str] = Field(default_factory=list, alias="tracesTo")

    model_config = {"populate_by_name": True}


class BacklogItem(BaseModel):
    id: str  # BL-n
    title: str
    description: str
    acceptance_criteria: list[str] = Field(default_factory=list, alias="acceptanceCriteria")
    story_points: int = Field(default=1, alias="storyPoints")
    traces_to: list[str] = Field(default_factory=list, alias="tracesTo")

    model_config = {"populate_by_name": True}


class TestDefinition(BaseModel):
    id: str  # TD-n
    title: str
    type: str = "integration"  # unit / integration / e2e
    scenario: str  # BDD Given/When/Then
    traces_to: list[str] = Field(default_factory=list, alias="tracesTo")

    model_config = {"populate_by_name": True}


# ---------------------------------------------------------------------------
# Stage models
# ---------------------------------------------------------------------------

class Idea(BaseModel):
    description: str = ""
    documents: list[str] = Field(default_factory=list)
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")

    model_config = {"populate_by_name": True}


class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    role: Literal["user", "assistant", "system"]
    content: str
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    edited_from_id: str | None = Field(default=None, alias="editedFromId")
    superseded: bool = False
    questions: list["ChatQuestion"] = Field(default_factory=list)

    model_config = {"populate_by_name": True}


class ProjectAttachment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    filename: str
    mime_type: str = Field(default="application/octet-stream", alias="mimeType")
    size_bytes: int = Field(default=0, alias="sizeBytes")
    uploaded_at: str = Field(default_factory=lambda: _now(), alias="uploadedAt")
    stored_path: str = Field(default="", alias="storedPath")
    extracted_text: str = Field(default="", alias="extractedText")
    prompt_context: str = Field(default="", alias="promptContext")

    model_config = {"populate_by_name": True}


class Vision(BaseModel):
    status: StageStatus = StageStatus.DRAFT
    problem_statement: str = Field(default="", alias="problemStatement")
    target_users: list[str] = Field(default_factory=list, alias="targetUsers")
    value_proposition: str = Field(default="", alias="valueProposition")
    success_metrics: list[str] = Field(default_factory=list, alias="successMetrics")
    goals: list[VisionGoal] = Field(default_factory=list)
    review_issues: list[ReviewIssue] = Field(default_factory=list, alias="reviewIssues")
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    approved_at: str | None = Field(default=None, alias="approvedAt")

    model_config = {"populate_by_name": True}


class Requirements(BaseModel):
    status: StageStatus = StageStatus.DRAFT
    functional: list[FunctionalRequirement] = Field(default_factory=list)
    non_functional: list[NonFunctionalRequirement] = Field(default_factory=list, alias="nonFunctional")
    review_issues: list[ReviewIssue] = Field(default_factory=list, alias="reviewIssues")
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    approved_at: str | None = Field(default=None, alias="approvedAt")

    model_config = {"populate_by_name": True}


class Architecture(BaseModel):
    status: StageStatus = StageStatus.DRAFT
    components: list[ArchitectureComponent] = Field(default_factory=list)
    data_model: dict[str, Any] = Field(default_factory=dict, alias="dataModel")
    diagram: str = ""
    review_issues: list[ReviewIssue] = Field(default_factory=list, alias="reviewIssues")
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    approved_at: str | None = Field(default=None, alias="approvedAt")

    model_config = {"populate_by_name": True}


class Backlog(BaseModel):
    status: StageStatus = StageStatus.DRAFT
    items: list[BacklogItem] = Field(default_factory=list)
    review_issues: list[ReviewIssue] = Field(default_factory=list, alias="reviewIssues")
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    approved_at: str | None = Field(default=None, alias="approvedAt")

    model_config = {"populate_by_name": True}


class Tests(BaseModel):
    status: StageStatus = StageStatus.DRAFT
    definitions: list[TestDefinition] = Field(default_factory=list)
    review_issues: list[ReviewIssue] = Field(default_factory=list, alias="reviewIssues")
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    approved_at: str | None = Field(default=None, alias="approvedAt")

    model_config = {"populate_by_name": True}


class Implement(BaseModel):
    status: StageStatus = StageStatus.DRAFT
    prompt: str = ""
    export_formats: list[str] = Field(
        default_factory=lambda: ["markdown", "json", "clipboard"],
        alias="exportFormats",
    )
    generated_at: str | None = Field(default=None, alias="generatedAt")
    repo_url: str = Field(default="", alias="repoUrl")
    repo_owner: str = Field(default="", alias="repoOwner")
    repo_name: str = Field(default="", alias="repoName")
    default_branch: str = Field(default="main", alias="defaultBranch")
    last_commit_sha: str = Field(default="", alias="lastCommitSha")
    run_status: ImplementRunStatus = Field(
        default=ImplementRunStatus.IDLE,
        alias="runStatus",
    )
    run_started_at: str | None = Field(default=None, alias="runStartedAt")
    run_finished_at: str | None = Field(default=None, alias="runFinishedAt")
    workspace_path: str = Field(default="", alias="workspacePath")
    last_error: str = Field(default="", alias="lastError")
    logs: str = ""

    model_config = {"populate_by_name": True}


class ChatQuestionOption(BaseModel):
    id: str
    label: str


class ChatQuestion(BaseModel):
    id: str
    prompt: str
    options: list[ChatQuestionOption] = Field(default_factory=list)
    allow_multiple: bool = Field(default=False, alias="allowMultiple")
    allow_custom: bool = Field(default=True, alias="allowCustom")

    model_config = {"populate_by_name": True}


ChatMessage.model_rebuild()


# ---------------------------------------------------------------------------
# Root project model
# ---------------------------------------------------------------------------

class Project(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str = ""
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    updated_at: str = Field(default_factory=lambda: _now(), alias="updatedAt")
    current_stage: Stage = Field(default=Stage.IDEA, alias="currentStage")
    idea: Idea = Field(default_factory=Idea)
    conversation: list[ChatMessage] = Field(default_factory=list)
    attachments: list[ProjectAttachment] = Field(default_factory=list)
    vision: Vision = Field(default_factory=Vision)
    requirements: Requirements = Field(default_factory=Requirements)
    architecture: Architecture = Field(default_factory=Architecture)
    backlog: Backlog = Field(default_factory=Backlog)
    tests: Tests = Field(default_factory=Tests)
    implement: Implement = Field(default_factory=Implement)

    model_config = {"populate_by_name": True}

    def get_stage_data(self, stage: Stage) -> BaseModel:
        return getattr(self, stage.value)

    def set_stage_data(self, stage: Stage, data: BaseModel) -> None:
        setattr(self, stage.value, data)


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------

class CreateProjectRequest(BaseModel):
    idea: str = ""
    name: str = ""
    documents: list[str] = Field(default_factory=list)


class RenameProjectRequest(BaseModel):
    name: str


class ProjectSummary(BaseModel):
    id: str
    name: str
    current_stage: Stage = Field(alias="currentStage")
    updated_at: str = Field(alias="updatedAt")
    last_message_preview: str = Field(default="", alias="lastMessagePreview")
    attachment_count: int = Field(default=0, alias="attachmentCount")

    model_config = {"populate_by_name": True}


class UpdateStageRequest(BaseModel):
    data: dict[str, Any]
    approve: bool = False


class GenerateResponse(BaseModel):
    project: Project
    issues: list[ReviewIssue] = Field(default_factory=list)

class ChatOperation(BaseModel):
    stage: Stage
    action: str  # generate | refine | guide | fix
    operation_id: str | None = Field(default=None, alias="operationId")
    review_issue_count: int = Field(default=0, alias="reviewIssueCount")
    cascaded_stages: list[Stage] = Field(default_factory=list, alias="cascadedStages")
    summary: str = ""
    questions: list[ChatQuestion] = Field(default_factory=list)

    model_config = {"populate_by_name": True}

class ChatRefineRequest(BaseModel):
    message: str
    stage: Stage | None = None

class ChatRefineResponse(BaseModel):
    assistant_message: str = Field(alias="assistantMessage")
    project: Project
    operation: ChatOperation

    model_config = {"populate_by_name": True}


class StartOperationRequest(BaseModel):
    message: str = ""
    stage: Stage | None = None
    edited_from_id: str | None = Field(default=None, alias="editedFromId")

    model_config = {"populate_by_name": True}


class FixIssueRequest(BaseModel):
    issue: ReviewIssue


class SaveStageOperationRequest(BaseModel):
    data: dict[str, Any]


class OperationRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str = Field(alias="projectId")
    type: OperationType
    status: OperationStatus = OperationStatus.RUNNING
    stage: Stage | None = None
    created_at: str = Field(default_factory=lambda: _now(), alias="createdAt")
    updated_at: str = Field(default_factory=lambda: _now(), alias="updatedAt")
    status_message: str = Field(default="", alias="statusMessage")
    error_message: str | None = Field(default=None, alias="errorMessage")
    assistant_message: str | None = Field(default=None, alias="assistantMessage")
    project: Project | None = None
    issues: list[ReviewIssue] = Field(default_factory=list)
    cascade_results: dict[str, list[ReviewIssue]] = Field(default_factory=dict, alias="cascadeResults")
    operation: ChatOperation | None = None

    model_config = {"populate_by_name": True}


class TraceabilityLink(BaseModel):
    source_id: str
    source_stage: str
    target_id: str
    target_stage: str


class TraceabilityMap(BaseModel):
    links: list[TraceabilityLink] = Field(default_factory=list)
    orphans: list[dict[str, str]] = Field(default_factory=list)
    coverage: dict[str, list[str]] = Field(default_factory=dict)


class ImplementExportResponse(BaseModel):
    format: str
    content: str


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
