from __future__ import annotations

import logging
from typing import Any

from agents.base import BaseAgent
from models import Project, ReviewIssue, Stage

logger = logging.getLogger(__name__)


class ReviewerAgent(BaseAgent):
    """Audits a newly generated stage against all previous stages."""

    async def run(self, project: Project, **kwargs: Any) -> list[ReviewIssue]:
        stage: Stage = kwargs["stage"]
        return await self.review(project, stage)

    async def review(self, project: Project, stage: Stage) -> list[ReviewIssue]:
        system_prompt = self._load_prompt("reviewer.txt")

        user_message = (
            f"STAGE UNDER REVIEW: {stage.value}\n\n"
            f"FULL PROJECT STATE:\n{self._build_project_context(project)}\n\n"
            "Review the stage indicated above. Return a JSON object with a single "
            'key "issues" containing an array of issue objects.'
        )

        raw = await self._call_llm(system_prompt, user_message)

        issues_data = raw.get("issues", raw if isinstance(raw, list) else [])
        issues: list[ReviewIssue] = []
        for item in issues_data:
            try:
                issues.append(ReviewIssue.model_validate(item))
            except Exception:
                logger.warning("Skipping unparseable review issue: %s", item)
        return issues
