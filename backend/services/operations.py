from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable

from models import OperationRecord, OperationStatus, OperationType, Stage, _now

logger = logging.getLogger(__name__)

OperationRunner = Callable[[Callable[[str], None]], Awaitable[dict]]


class OperationService:
    """Tracks long-running backend operations and allows cancellation."""

    def __init__(self):
        self._records: dict[str, OperationRecord] = {}
        self._tasks: dict[str, asyncio.Task] = {}
        self._project_locks: dict[str, asyncio.Lock] = {}

    def start(
        self,
        *,
        project_id: str,
        operation_type: OperationType,
        stage: Stage | None,
        status_message: str,
        runner: OperationRunner,
    ) -> OperationRecord:
        record = OperationRecord(
            projectId=project_id,
            type=operation_type,
            stage=stage,
            status=OperationStatus.RUNNING,
            statusMessage=status_message,
        )
        self._records[record.id] = record
        self._tasks[record.id] = asyncio.create_task(self._run(record.id, runner))
        return self._records[record.id]

    def get(self, operation_id: str) -> OperationRecord:
        if operation_id not in self._records:
            raise KeyError(operation_id)
        return self._records[operation_id]

    def cancel(self, operation_id: str) -> OperationRecord:
        record = self.get(operation_id)
        task = self._tasks.get(operation_id)
        if record.status in {OperationStatus.COMPLETED, OperationStatus.CANCELLED, OperationStatus.FAILED}:
            return record
        record.status = OperationStatus.CANCEL_REQUESTED
        record.status_message = "Cancellation requested"
        record.updated_at = _now()
        if task and not task.done():
            task.cancel()
        return record

    async def _run(self, operation_id: str, runner: OperationRunner) -> None:
        record = self._records[operation_id]
        project_lock = self._project_locks.setdefault(record.project_id, asyncio.Lock())

        def progress(message: str) -> None:
            current = self._records[operation_id]
            if current.status in {OperationStatus.CANCELLED, OperationStatus.CANCEL_REQUESTED}:
                return
            current.status_message = message
            current.updated_at = _now()

        try:
            async with project_lock:
                payload = await runner(progress)
            record = self._records[operation_id]
            record.status = OperationStatus.COMPLETED
            record.status_message = payload.get("statusMessage", record.status_message or "Completed")
            record.updated_at = _now()
            if "project" in payload:
                record.project = payload["project"]
            if "issues" in payload:
                record.issues = payload["issues"]
            if "assistantMessage" in payload:
                record.assistant_message = payload["assistantMessage"]
            if "cascadeResults" in payload:
                record.cascade_results = payload["cascadeResults"]
            if "operation" in payload:
                record.operation = payload["operation"]
        except asyncio.CancelledError:
            record = self._records[operation_id]
            record.status = OperationStatus.CANCELLED
            record.status_message = "Cancelled"
            record.updated_at = _now()
            logger.info("Operation %s cancelled", operation_id)
            raise
        except Exception as exc:
            logger.exception("Operation %s failed", operation_id)
            record = self._records[operation_id]
            record.status = OperationStatus.FAILED
            record.status_message = "Failed"
            record.error_message = str(exc)
            record.updated_at = _now()
        finally:
            self._tasks.pop(operation_id, None)
