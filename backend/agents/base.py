from __future__ import annotations

import json
import logging
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import anthropic

from config import ANTHROPIC_API_KEY, CLAUDE_MODEL, PROMPTS_DIR
from models import Project

logger = logging.getLogger(__name__)


class BaseAgent(ABC):
    """Abstract base for all LLM-backed agents."""

    def __init__(self, model: str | None = None):
        self.client = anthropic.AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
        self.model = model or CLAUDE_MODEL

    def _load_prompt(self, filename: str) -> str:
        path = PROMPTS_DIR / filename
        return path.read_text(encoding="utf-8")

    def _build_project_context(self, project: Project) -> str:
        """Serialize relevant project state as JSON for the LLM context."""
        return project.model_dump_json(indent=2, by_alias=True)

    async def _call_llm(
        self,
        system_prompt: str,
        user_message: str,
        *,
        max_tokens: int = 8192,
    ) -> dict[str, Any]:
        """Call Claude and parse the JSON response. Retries once on parse failure."""
        for attempt in range(2):
            response = await self.client.messages.create(
                model=self.model,
                max_tokens=max_tokens,
                system=system_prompt,
                messages=[{"role": "user", "content": user_message}],
            )
            text = response.content[0].text

            # Strip markdown fences the model sometimes wraps around JSON
            stripped = text.strip()
            if stripped.startswith("```"):
                first_newline = stripped.index("\n")
                stripped = stripped[first_newline + 1:]
                if stripped.endswith("```"):
                    stripped = stripped[:-3]
                stripped = stripped.strip()

            try:
                return json.loads(stripped)
            except json.JSONDecodeError:
                if attempt == 0:
                    logger.warning("JSON parse failed (attempt %d), retrying…", attempt + 1)
                    continue
                logger.error("JSON parse failed after retry. Raw response:\n%s", text[:500])
                raise

        # unreachable, but keeps mypy happy
        raise RuntimeError("Exhausted retries")

    @abstractmethod
    async def run(self, project: Project, **kwargs: Any) -> Any:
        ...
