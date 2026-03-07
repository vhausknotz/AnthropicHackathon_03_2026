from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any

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

    model_config = {"populate_by_name": True}


# ---------------------------------------------------------------------------
# Root project model
# ---------------------------------------------------------------------------

class Project(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str = ""
    current_stage: Stage = Field(default=Stage.IDEA, alias="currentStage")
    idea: Idea = Field(default_factory=Idea)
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
    idea: str
    name: str = ""
    documents: list[str] = Field(default_factory=list)


class UpdateStageRequest(BaseModel):
    data: dict[str, Any]
    approve: bool = False


class GenerateResponse(BaseModel):
    project: Project
    issues: list[ReviewIssue] = Field(default_factory=list)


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
