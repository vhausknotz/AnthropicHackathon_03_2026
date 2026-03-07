from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable
from typing import Any

from agents.generator import GeneratorAgent, STAGE_MODEL_MAP
from agents.chat_refiner import ChatRefinerAgent
from agents.planner import PlannerAgent
from agents.reviewer import ReviewerAgent
from config import MAX_REFINEMENT_CYCLES
from models import (
    ChatOperation,
    ChatQuestion,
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
        self.chat_refiner = ChatRefinerAgent()
        self.reviewer = ReviewerAgent()
        self.planner = PlannerAgent()

    @staticmethod
    async def _checkpoint(progress: Callable[[str], None] | None, message: str | None = None) -> None:
        if message and progress:
            progress(message)
        await asyncio.sleep(0)

    async def run_generate(
        self,
        project: Project,
        stage: Stage,
        progress: Callable[[str], None] | None = None,
    ) -> Project:
        """Generate content for a stage (no review)."""
        await self._checkpoint(progress, f"Generating {stage.value}")
        raw = await self.generator.generate(project, stage)
        project = self._apply_generation(project, stage, raw)
        self.project_service.save_project(project)
        return project

    async def run_review(
        self,
        project: Project,
        stage: Stage,
        progress: Callable[[str], None] | None = None,
    ) -> list[ReviewIssue]:
        """Review a stage and store the issues."""
        await self._checkpoint(progress, f"Reviewing {stage.value}")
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
        self,
        project: Project,
        stage: Stage,
        progress: Callable[[str], None] | None = None,
    ) -> tuple[Project, list[ReviewIssue]]:
        """Core loop: generate → review → refine (up to MAX_REFINEMENT_CYCLES)."""
        logger.info("Starting generate-review loop for stage: %s", stage.value)

        # Step 1: Generate
        await self._checkpoint(progress, f"Generating {stage.value}")
        raw = await self.generator.generate(project, stage)
        project = self._apply_generation(project, stage, raw)

        all_issues: list[ReviewIssue] = []

        for cycle in range(MAX_REFINEMENT_CYCLES + 1):
            # Step 2: Review
            await self._checkpoint(progress, f"Reviewing {stage.value}")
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
            await self._checkpoint(progress, f"Refining {stage.value} ({cycle + 1}/{MAX_REFINEMENT_CYCLES})")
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
        self,
        project: Project,
        from_stage: Stage,
        progress: Callable[[str], None] | None = None,
    ) -> tuple[Project, dict[str, list[ReviewIssue]]]:
        """Re-generate all downstream stages affected by a change."""
        await self._checkpoint(progress, f"Planning cascade from {from_stage.value}")
        downstream = await self.planner.plan_cascade(project, from_stage)
        stage_issues: dict[str, list[ReviewIssue]] = {}

        for stage in downstream:
            logger.info("Cascade: regenerating %s", stage.value)
            await self._checkpoint(progress, f"Cascading into {stage.value}")
            project, issues = await self.run_generate_review_loop(project, stage, progress=progress)
            stage_issues[stage.value] = issues

        self.project_service.save_project(project)
        return project, stage_issues

    async def run_fix_issue(
        self,
        project: Project,
        stage: Stage,
        issue: ReviewIssue,
        progress: Callable[[str], None] | None = None,
    ) -> tuple[Project, list[ReviewIssue]]:
        """Refine a stage against a specific review issue and persist the updated review state."""
        logger.info("Starting targeted fix for %s: %s", stage.value, issue.message)
        current_issues = [issue]

        for cycle in range(MAX_REFINEMENT_CYCLES + 1):
            await self._checkpoint(progress, f"Fixing {stage.value} ({cycle + 1}/{MAX_REFINEMENT_CYCLES + 1})")
            raw = await self.generator.refine(project, stage, current_issues)
            project = self._apply_generation(project, stage, raw)
            self.project_service.save_project(project)

            await self._checkpoint(progress, f"Reviewing {stage.value} after fix")
            current_issues = await self.run_review(project, stage, progress=progress)
            blocking_errors = [
                candidate
                for candidate in current_issues
                if candidate.severity == ReviewIssueSeverity.ERROR
            ]
            if not blocking_errors:
                break

        project = self.project_service.get_project(project.id)
        return project, current_issues

    async def run_manual_stage_update(
        self,
        project_id: str,
        stage: Stage,
        data: dict[str, Any],
        progress: Callable[[str], None] | None = None,
    ) -> tuple[Project, list[ReviewIssue], list[Stage]]:
        await self._checkpoint(progress, f"Saving {stage.value}")
        project = self.project_service.update_stage(project_id, stage, data, approve=False)

        await self._checkpoint(progress, f"Reviewing {stage.value}")
        issues = await self.run_review(project, stage, progress=progress)
        project = self.project_service.get_project(project.id)

        cascaded_stages: list[Stage] = []
        downstream = await self.planner.plan_cascade(project, stage)
        if downstream:
            project, stage_issues = await self.run_cascade(project, stage, progress=progress)
            cascaded_stages = [Stage(name) for name in stage_issues.keys()]

        return project, issues, cascaded_stages

    async def run_chat_refinement(
        self,
        project: Project,
        message: str,
        requested_stage: Stage | None = None,
        progress: Callable[[str], None] | None = None,
    ) -> tuple[Project, str, ChatOperation]:
        """Refine a stage based on a conversational user message."""
        if project.current_stage == Stage.IDEA:
            project.idea.description = message
            if not project.name or project.name == "Untitled Project":
                words = message.strip().split()
                if words:
                    project.name = " ".join(words[:6])[:60]
            self.project_service.save_project(project)

            project, issues = await self.run_generate_review_loop(project, Stage.VISION, progress=progress)
            project.current_stage = Stage.VISION
            self.project_service.save_project(project)
            summary = (
                f"Generated vision from your idea. "
                f"Review found {len(issues)} issue(s)."
            )
            return (
                project,
                "I turned your idea into an initial vision draft. Review it on the right, then approve it or keep refining in chat.",
                ChatOperation(
                    stage=Stage.VISION,
                    action="generate",
                    reviewIssueCount=len(issues),
                    cascadedStages=[],
                    summary=summary,
                ),
            )

        editable_stages = set(STAGE_MODEL_MAP.keys())
        await self._checkpoint(progress, "Understanding your refinement request")
        result = await self.chat_refiner.refine_from_chat(project, message, requested_stage)

        stage_value = result.get("stage")
        data = result.get("data", {}) or {}
        questions = self._parse_questions(result.get("questions"))
        assistant_message = result.get(
            "assistantMessage",
            "I reviewed your request and updated the plan.",
        )

        try:
            stage = Stage(stage_value)
        except Exception:
            # Fallback to requested stage/current stage if the model returns an invalid value.
            if requested_stage is not None:
                stage = requested_stage
            elif project.current_stage in STAGE_MODEL_MAP:
                stage = project.current_stage
            else:
                stage = Stage.VISION

        if stage not in editable_stages:
            fallback_stage = Stage.VISION
            if requested_stage in editable_stages:
                fallback_stage = requested_stage
            elif project.current_stage in editable_stages:
                fallback_stage = project.current_stage
            stage = fallback_stage

        if not data:
            return (
                project,
                assistant_message,
                ChatOperation(
                    stage=stage,
                    action="guide",
                    reviewIssueCount=0,
                    cascadedStages=[],
                    summary="No direct stage changes were applied.",
                    questions=questions,
                ),
            )

        project = self.project_service.update_stage(project.id, stage, data, approve=False)
        issues = await self.run_review(project, stage, progress=progress)
        project = self.project_service.get_project(project.id)

        cascaded_stages: list[Stage] = []
        downstream = await self.planner.plan_cascade(project, stage)
        if downstream:
            project, stage_issues = await self.run_cascade(project, stage, progress=progress)
            cascaded_stages = [Stage(s) for s in stage_issues.keys() if s in [st.value for st in Stage]]

        summary = (
            f"Updated {stage.value}. "
            f"Review found {len(issues)} issue(s). "
            f"{'Cascade completed.' if cascaded_stages else 'No cascade needed.'}"
        )
        return (
            project,
            assistant_message,
            ChatOperation(
                stage=stage,
                action="refine",
                reviewIssueCount=len(issues),
                cascadedStages=cascaded_stages,
                summary=summary,
                questions=questions,
            ),
        )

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

    @staticmethod
    def _parse_questions(raw_questions: Any) -> list[ChatQuestion]:
        if not raw_questions:
            return []
        questions: list[ChatQuestion] = []
        for raw_question in raw_questions:
            try:
                questions.append(ChatQuestion.model_validate(raw_question))
            except Exception:
                continue
        return questions
