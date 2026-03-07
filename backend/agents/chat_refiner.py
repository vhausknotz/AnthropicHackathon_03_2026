from __future__ import annotations

from typing import Any

from agents.base import BaseAgent
from models import Project, Stage, STAGE_ORDER


class ChatRefinerAgent(BaseAgent):
    """Interprets a user chat message into stage-specific refinement edits."""

    async def run(self, project: Project, **kwargs: Any) -> dict[str, Any]:
        message: str = kwargs["message"]
        stage: Stage | None = kwargs.get("stage")
        return await self.refine_from_chat(project, message, stage)

    async def refine_from_chat(
        self,
        project: Project,
        message: str,
        stage: Stage | None = None,
    ) -> dict[str, Any]:
        system_prompt = self._load_prompt("chat_refiner.txt")
        inferred_stage = stage or self._infer_stage(project)

        user_message = (
            f"USER MESSAGE:\n{message}\n\n"
            f"TARGET STAGE: {inferred_stage.value}\n\n"
            f"FULL PROJECT STATE:\n{self._build_project_context(project)}"
        )
        return await self._call_llm(system_prompt, user_message)

    @staticmethod
    def _infer_stage(project: Project) -> Stage:
        if project.current_stage in STAGE_ORDER:
            if project.current_stage == Stage.IDEA:
                return Stage.VISION
            if project.current_stage == Stage.IMPLEMENT:
                return Stage.TESTS
            return project.current_stage
        return Stage.VISION

