from __future__ import annotations

import asyncio
import json
import logging
from abc import ABC, abstractmethod
from typing import Any

import anthropic
import httpx

from config import ANTHROPIC_API_KEY, CLAUDE_MODEL, PROMPTS_DIR
from models import Project

logger = logging.getLogger(__name__)

MAX_CONTEXT_CHARS = 24000
MAX_DOC_CHARS = 6000
MAX_DOCS = 3
RATE_LIMIT_RETRIES = 3
MAX_JSON_PARSE_RETRIES = 3
MAX_OUTPUT_TOKENS = 16384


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
        """Serialize a compact, token-aware subset of project state for the LLM."""
        payload = {
            "name": project.name,
            "currentStage": project.current_stage.value,
            "idea": {
                "description": self._truncate_text(project.idea.description, 2000),
                "documents": self._truncate_documents(project.idea.documents),
            },
            "vision": self._stage_payload(project.vision),
            "requirements": self._stage_payload(project.requirements),
            "architecture": self._stage_payload(project.architecture),
            "backlog": self._stage_payload(project.backlog),
            "tests": self._stage_payload(project.tests),
        }
        return self._truncate_text(
            json.dumps(payload, separators=(",", ":"), ensure_ascii=False),
            MAX_CONTEXT_CHARS,
        )

    async def _call_llm(
        self,
        system_prompt: str,
        user_message: str,
        *,
        max_tokens: int = 4096,
    ) -> Any:
        """Call Claude and parse the JSON response, expanding output budget if needed."""
        user_message = self._truncate_text(user_message, MAX_CONTEXT_CHARS)
        current_max_tokens = max_tokens

        for attempt in range(MAX_JSON_PARSE_RETRIES):
            response = await self._create_with_retry(
                system_prompt=system_prompt,
                user_message=user_message,
                max_tokens=current_max_tokens,
            )
            text = self._extract_response_text(response)
            stop_reason = getattr(response, "stop_reason", None)

            try:
                return self._parse_json_response(text)
            except json.JSONDecodeError:
                should_expand_budget = (
                    stop_reason == "max_tokens" and current_max_tokens < MAX_OUTPUT_TOKENS
                )
                if should_expand_budget:
                    next_max_tokens = min(current_max_tokens * 2, MAX_OUTPUT_TOKENS)
                    logger.warning(
                        "Claude response hit max_tokens at %d tokens; retrying with %d.",
                        current_max_tokens,
                        next_max_tokens,
                    )
                    current_max_tokens = next_max_tokens
                    continue

                if attempt < MAX_JSON_PARSE_RETRIES - 1:
                    logger.warning(
                        "JSON parse failed (attempt %d/%d, stop_reason=%s), retrying…",
                        attempt + 1,
                        MAX_JSON_PARSE_RETRIES,
                        stop_reason,
                    )
                    continue
                logger.error(
                    "JSON parse failed after %d attempts. stop_reason=%s Raw response:\n%s",
                    MAX_JSON_PARSE_RETRIES,
                    stop_reason,
                    text[:500],
                )
                raise

        # unreachable, but keeps mypy happy
        raise RuntimeError("Exhausted retries")

    async def _create_with_retry(
        self,
        *,
        system_prompt: str,
        user_message: str,
        max_tokens: int,
    ) -> Any:
        delay_seconds = 2
        last_exc: Exception | None = None

        for attempt in range(RATE_LIMIT_RETRIES + 1):
            try:
                return await self.client.messages.create(
                    model=self.model,
                    max_tokens=max_tokens,
                    system=system_prompt,
                    messages=[{"role": "user", "content": user_message}],
                )
            except anthropic.RateLimitError as exc:
                last_exc = exc
                message = str(exc)
                if attempt >= RATE_LIMIT_RETRIES:
                    raise RuntimeError(
                        "Claude is rate limited right now. The app now sends a reduced context, "
                        "but this request still exceeded the current limit. Please retry in a moment "
                        "or reduce attached document size."
                    ) from exc
                logger.warning("Claude rate limited, retrying in %ss (attempt %d)", delay_seconds, attempt + 1)
                await asyncio.sleep(delay_seconds)
                delay_seconds *= 2
            except Exception as exc:
                last_exc = exc
                raise

        if last_exc is not None:
            raise last_exc
        raise RuntimeError("Claude request failed before returning a response.")

    @abstractmethod
    async def run(self, project: Project, **kwargs: Any) -> Any:
        ...

    @staticmethod
    def _extract_response_text(response: Any) -> str:
        parts: list[str] = []
        for block in getattr(response, "content", []):
            text = getattr(block, "text", None)
            if text:
                parts.append(text)
        return "".join(parts).strip()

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

    @staticmethod
    def _truncate_text(text: str, limit: int) -> str:
        normalized = (text or "").strip()
        if len(normalized) <= limit:
            return normalized
        keep = max(limit - 64, 0)
        return normalized[:keep] + "\n...[truncated for rate-limit safety]..."

    def _truncate_documents(self, documents: list[str]) -> list[str]:
        trimmed: list[str] = []
        for doc in documents[:MAX_DOCS]:
            trimmed.append(self._truncate_text(doc, MAX_DOC_CHARS))
        return trimmed

    def _stage_payload(self, stage: Any) -> Any:
        raw = stage.model_dump(by_alias=True)
        raw.pop("createdAt", None)
        raw.pop("approvedAt", None)
        raw.pop("reviewIssues", None)

        if "problemStatement" in raw:
            raw["problemStatement"] = self._truncate_text(raw["problemStatement"], 1200)
        if "valueProposition" in raw:
            raw["valueProposition"] = self._truncate_text(raw["valueProposition"], 1200)
        if "diagram" in raw:
            raw["diagram"] = self._truncate_text(raw["diagram"], 2500)
        if "dataModel" in raw:
            raw["dataModel"] = raw["dataModel"]
        if "items" in raw:
            raw["items"] = raw["items"][:12]
        if "definitions" in raw:
            raw["definitions"] = raw["definitions"][:12]
        if "functional" in raw:
            raw["functional"] = raw["functional"][:20]
        if "nonFunctional" in raw:
            raw["nonFunctional"] = raw["nonFunctional"][:20]
        if "components" in raw:
            raw["components"] = raw["components"][:12]
        if "goals" in raw:
            raw["goals"] = raw["goals"][:12]
        return raw
