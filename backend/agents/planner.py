from __future__ import annotations

import logging
from typing import Any

from agents.base import BaseAgent
from models import Project, Stage, STAGE_ORDER, StageStatus

logger = logging.getLogger(__name__)

# Stages that can be generated (idea and implement are special)
GENERATABLE_STAGES = [
    Stage.VISION,
    Stage.REQUIREMENTS,
    Stage.ARCHITECTURE,
    Stage.BACKLOG,
    Stage.TESTS,
]


class PlannerAgent(BaseAgent):
    """Determines which downstream stages need re-generation after an upstream change.

    v1 uses a simple heuristic: every stage after the modified one that has
    already been generated (status != draft) needs to be re-done.
    """

    async def run(self, project: Project, **kwargs: Any) -> list[Stage]:
        modified_stage: Stage = kwargs["modified_stage"]
        return await self.plan_cascade(project, modified_stage)

    async def plan_cascade(
        self, project: Project, modified_stage: Stage
    ) -> list[Stage]:
        modified_idx = STAGE_ORDER.index(modified_stage)

        downstream: list[Stage] = []
        for stage in STAGE_ORDER[modified_idx + 1:]:
            if stage == Stage.IMPLEMENT:
                continue
            stage_data = project.get_stage_data(stage)
            if hasattr(stage_data, "status") and stage_data.status != StageStatus.DRAFT:
                downstream.append(stage)

        if downstream:
            logger.info(
                "Cascade from %s → regenerating: %s",
                modified_stage.value,
                [s.value for s in downstream],
            )

        return downstream
