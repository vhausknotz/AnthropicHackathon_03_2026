from __future__ import annotations

import logging
from typing import Any

from agents.generator import GeneratorAgent, STAGE_MODEL_MAP
from agents.planner import PlannerAgent
from agents.reviewer import ReviewerAgent
from config import MAX_REFINEMENT_CYCLES
from models import (
    Project,
    ReviewIssue,
    ReviewIssueSeverity,
    Stage,
    StageStatus,
    _now,
)
from services.project import ProjectService

logger = logging.getLogger(__name__)


class PipelineService:
    """Orchestrates the generate → review → refine loop."""

    def __init__(self, project_service: ProjectService):
        self.project_service = project_service
        self.generator = GeneratorAgent()
        self.reviewer = ReviewerAgent()
        self.planner = PlannerAgent()

    async def run_generate(self, project: Project, stage: Stage) -> Project:
        """Generate content for a stage (no review)."""
        raw = await self.generator.generate(project, stage)
        project = self._apply_generation(project, stage, raw)
        self.project_service.save_project(project)
        return project

    async def run_review(self, project: Project, stage: Stage) -> list[ReviewIssue]:
        """Review a stage and store the issues."""
        issues = await self.reviewer.review(project, stage)
        stage_obj = project.get_stage_data(stage)
        if hasattr(stage_obj, "review_issues"):
            stage_obj.review_issues = issues
        if hasattr(stage_obj, "status"):
            stage_obj.status = StageStatus.IN_REVIEW
        project.set_stage_data(stage, stage_obj)
        self.project_service.save_project(project)
        return issues

    async def run_generate_review_loop(
        self, project: Project, stage: Stage
    ) -> tuple[Project, list[ReviewIssue]]:
        """Core loop: generate → review → refine (up to MAX_REFINEMENT_CYCLES)."""
        logger.info("Starting generate-review loop for stage: %s", stage.value)

        # Step 1: Generate
        raw = await self.generator.generate(project, stage)
        project = self._apply_generation(project, stage, raw)

        all_issues: list[ReviewIssue] = []

        for cycle in range(MAX_REFINEMENT_CYCLES + 1):
            # Step 2: Review
            issues = await self.reviewer.review(project, stage)
            all_issues = issues

            errors = [i for i in issues if i.severity == ReviewIssueSeverity.ERROR]

            if not errors or cycle == MAX_REFINEMENT_CYCLES:
                if errors:
                    logger.warning(
                        "Stage %s still has %d errors after %d refinement cycles — handing to human",
                        stage.value, len(errors), MAX_REFINEMENT_CYCLES,
                    )
                break

            # Step 3: Refine
            logger.info(
                "Stage %s: %d errors found, refining (cycle %d/%d)",
                stage.value, len(errors), cycle + 1, MAX_REFINEMENT_CYCLES,
            )
            raw = await self.generator.refine(project, stage, issues)
            project = self._apply_generation(project, stage, raw)

        # Store final issues and set status
        stage_obj = project.get_stage_data(stage)
        if hasattr(stage_obj, "review_issues"):
            stage_obj.review_issues = all_issues
        if hasattr(stage_obj, "status"):
            stage_obj.status = StageStatus.IN_REVIEW
        project.set_stage_data(stage, stage_obj)

        self.project_service.save_project(project)
        logger.info(
            "Stage %s complete: %d issues (%d errors)",
            stage.value,
            len(all_issues),
            len([i for i in all_issues if i.severity == ReviewIssueSeverity.ERROR]),
        )
        return project, all_issues

    async def run_cascade(
        self, project: Project, from_stage: Stage
    ) -> tuple[Project, dict[str, list[ReviewIssue]]]:
        """Re-generate all downstream stages affected by a change."""
        downstream = await self.planner.plan_cascade(project, from_stage)
        stage_issues: dict[str, list[ReviewIssue]] = {}

        for stage in downstream:
            logger.info("Cascade: regenerating %s", stage.value)
            project, issues = await self.run_generate_review_loop(project, stage)
            stage_issues[stage.value] = issues

        self.project_service.save_project(project)
        return project, stage_issues

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _apply_generation(
        self, project: Project, stage: Stage, raw: dict[str, Any]
    ) -> Project:
        """Apply raw LLM output to the project's stage model."""
        model_cls = STAGE_MODEL_MAP[stage]

        # The LLM may return just the content fields without status/timestamps,
        # so we merge with existing stage data.
        existing = project.get_stage_data(stage)
        merged: dict[str, Any] = existing.model_dump(by_alias=True)
        merged.update(raw)
        merged["status"] = StageStatus.DRAFT.value
        merged["createdAt"] = merged.get("createdAt", _now())

        new_stage = model_cls.model_validate(merged)
        project.set_stage_data(stage, new_stage)
        return project
