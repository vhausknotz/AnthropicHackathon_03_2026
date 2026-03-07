from __future__ import annotations

import json
import logging
from abc import ABC, abstractmethod
from typing import Any

import anthropic
import httpx

from config import ANTHROPIC_API_KEY, CLAUDE_MODEL, PROMPTS_DIR
from models import Project

logger = logging.getLogger(__name__)


class BaseAgent(ABC):
    """Abstract base for all LLM-backed agents."""

    def __init__(self, model: str | None = None):
        self.client = anthropic.AsyncAnthropic(
            api_key=ANTHROPIC_API_KEY,
            http_client=httpx.AsyncClient(trust_env=False),
        )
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
    ) -> Any:
        """Call Claude and parse the JSON response. Retries once on parse failure."""
        for attempt in range(2):
            try:
                response = await self.client.messages.create(
                    model=self.model,
                    max_tokens=max_tokens,
                    system=system_prompt,
                    messages=[{"role": "user", "content": user_message}],
                )
            except Exception as exc:
                raise
            text = response.content[0].text

            try:
                return self._parse_json_response(text)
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

    @staticmethod
    def _parse_json_response(text: str) -> Any:
        """Parse JSON from model output, tolerating markdown fences and trailing prose."""
        stripped = text.strip()

        # Common case: model wraps JSON in markdown fences.
        if stripped.startswith("```"):
            lines = stripped.splitlines()
            if lines:
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            stripped = "\n".join(lines).strip()

        try:
            return json.loads(stripped)
        except json.JSONDecodeError:
            # Fallback: decode the first JSON value in the text and ignore trailing content.
            decoder = json.JSONDecoder()
            first_brace = stripped.find("{")
            first_bracket = stripped.find("[")
            starts = [i for i in (first_brace, first_bracket) if i != -1]
            start_idx = min(starts) if starts else 0
            parsed, _ = decoder.raw_decode(stripped[start_idx:])
            return parsed
