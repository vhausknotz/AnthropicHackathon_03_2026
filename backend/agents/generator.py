from __future__ import annotations

import json
import logging
from typing import Any

from agents.base import BaseAgent
from models import (
    Architecture,
    Backlog,
    Project,
    Requirements,
    ReviewIssue,
    Stage,
    StageStatus,
    Tests,
    Vision,
)

logger = logging.getLogger(__name__)

STAGE_PROMPT_MAP: dict[Stage, str] = {
    Stage.VISION: "generator_vision.txt",
    Stage.REQUIREMENTS: "generator_requirements.txt",
    Stage.ARCHITECTURE: "generator_architecture.txt",
    Stage.BACKLOG: "generator_backlog.txt",
    Stage.TESTS: "generator_tests.txt",
}

STAGE_MODEL_MAP: dict[Stage, type] = {
    Stage.VISION: Vision,
    Stage.REQUIREMENTS: Requirements,
    Stage.ARCHITECTURE: Architecture,
    Stage.BACKLOG: Backlog,
    Stage.TESTS: Tests,
}


class GeneratorAgent(BaseAgent):
    """Produces structured content for each planning stage."""

    async def run(self, project: Project, **kwargs: Any) -> Any:
        stage = kwargs.get("stage")
        issues = kwargs.get("issues")
        if issues:
            return await self.refine(project, stage, issues)
        return await self.generate(project, stage)

    async def generate(self, project: Project, stage: Stage) -> dict[str, Any]:
        system_prompt = self._load_prompt(STAGE_PROMPT_MAP[stage])
        user_message = self._build_generation_context(project, stage)
        raw = await self._call_llm(system_prompt, user_message)
        return raw

    async def refine(
        self,
        project: Project,
        stage: Stage,
        issues: list[ReviewIssue],
    ) -> dict[str, Any]:
        system_prompt = self._load_prompt(STAGE_PROMPT_MAP[stage])
        base_context = self._build_generation_context(project, stage)

        issues_json = json.dumps(
            [i.model_dump(by_alias=True) for i in issues], indent=2
        )
        user_message = (
            f"{base_context}\n\n"
            f"--- REVIEWER ISSUES (fix these) ---\n{issues_json}\n\n"
            "Regenerate the stage content, addressing every issue above. "
            "Keep all existing IDs stable where possible. "
            "Return ONLY the corrected JSON."
        )
        raw = await self._call_llm(system_prompt, user_message)
        return raw

    # ------------------------------------------------------------------

    def _build_generation_context(self, project: Project, stage: Stage) -> str:
        """Assemble approved upstream stages as context for the generator."""
        sections: list[str] = []

        sections.append(f"PROJECT NAME: {project.name or 'Untitled'}")
        sections.append(f"IDEA:\n{project.idea.description}")

        if project.idea.documents:
            sections.append(f"ATTACHED DOCUMENTS:\n" + "\n".join(project.idea.documents))

        if stage != Stage.VISION and project.vision.status == StageStatus.APPROVED:
            sections.append(
                f"APPROVED VISION:\n{project.vision.model_dump_json(indent=2, by_alias=True)}"
            )

        if stage not in (Stage.VISION, Stage.REQUIREMENTS) and project.requirements.status == StageStatus.APPROVED:
            sections.append(
                f"APPROVED REQUIREMENTS:\n{project.requirements.model_dump_json(indent=2, by_alias=True)}"
            )

        if stage not in (Stage.VISION, Stage.REQUIREMENTS, Stage.ARCHITECTURE) and project.architecture.status == StageStatus.APPROVED:
            sections.append(
                f"APPROVED ARCHITECTURE:\n{project.architecture.model_dump_json(indent=2, by_alias=True)}"
            )

        if stage == Stage.TESTS and project.backlog.status == StageStatus.APPROVED:
            sections.append(
                f"APPROVED BACKLOG:\n{project.backlog.model_dump_json(indent=2, by_alias=True)}"
            )

        # Include current stage's existing content if we're regenerating
        current = project.get_stage_data(stage)
        if hasattr(current, "status") and current.status != StageStatus.DRAFT:
            sections.append(
                f"CURRENT {stage.value.upper()} (being regenerated):\n"
                f"{current.model_dump_json(indent=2, by_alias=True)}"
            )

        return "\n\n".join(sections)
