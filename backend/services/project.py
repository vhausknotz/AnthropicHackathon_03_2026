from __future__ import annotations

import json
import logging
from pathlib import Path

from config import DATA_DIR
from models import (
    Architecture,
    Backlog,
    CreateProjectRequest,
    Idea,
    Project,
    Requirements,
    Stage,
    StageStatus,
    Tests,
    TraceabilityLink,
    TraceabilityMap,
    _now,
)

logger = logging.getLogger(__name__)


class ProjectService:
    """CRUD operations for projects stored as JSON files on disk."""

    def __init__(self, data_dir: Path | None = None):
        self.data_dir = data_dir or DATA_DIR
        self.data_dir.mkdir(parents=True, exist_ok=True)

    def _path(self, project_id: str) -> Path:
        return self.data_dir / f"{project_id}.json"

    def create_project(self, req: CreateProjectRequest) -> Project:
        project = Project(
            name=req.name or "Untitled Project",
            idea=Idea(
                description=req.idea,
                documents=req.documents,
            ),
        )
        self.save_project(project)
        logger.info("Created project %s", project.id)
        return project

    def get_project(self, project_id: str) -> Project:
        path = self._path(project_id)
        if not path.exists():
            raise FileNotFoundError(f"Project {project_id} not found")
        raw = json.loads(path.read_text(encoding="utf-8"))
        return Project.model_validate(raw)

    def save_project(self, project: Project) -> None:
        path = self._path(project.id)
        path.write_text(
            project.model_dump_json(indent=2, by_alias=True),
            encoding="utf-8",
        )

    def list_projects(self) -> list[dict]:
        projects = []
        for path in self.data_dir.glob("*.json"):
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
                projects.append({
                    "id": raw.get("id"),
                    "name": raw.get("name", "Untitled"),
                    "currentStage": raw.get("currentStage", "idea"),
                })
            except Exception:
                logger.warning("Skipping corrupt project file: %s", path)
        return projects

    def update_stage(
        self,
        project_id: str,
        stage: Stage,
        data: dict,
        approve: bool = False,
    ) -> Project:
        project = self.get_project(project_id)
        stage_obj = project.get_stage_data(stage)
        model_cls = type(stage_obj)
        merged = stage_obj.model_dump(by_alias=True)
        merged.update(data)

        # A manual edit invalidates prior approval until the stage is reviewed again.
        if data and not approve:
            if "status" in merged:
                merged["status"] = StageStatus.DRAFT.value
            if "approvedAt" in merged:
                merged["approvedAt"] = None
            if stage != Stage.IDEA:
                project.current_stage = stage

        stage_obj = model_cls.model_validate(merged)

        if approve and hasattr(stage_obj, "status"):
            stage_obj.status = StageStatus.APPROVED
            if hasattr(stage_obj, "approved_at"):
                stage_obj.approved_at = _now()
            self._advance_stage(project, stage)

        project.set_stage_data(stage, stage_obj)
        self.save_project(project)
        return project

    def approve_stage(self, project_id: str, stage: Stage) -> Project:
        project = self.get_project(project_id)
        stage_obj = project.get_stage_data(stage)

        if hasattr(stage_obj, "status"):
            stage_obj.status = StageStatus.APPROVED
        if hasattr(stage_obj, "approved_at"):
            stage_obj.approved_at = _now()

        project.set_stage_data(stage, stage_obj)
        self._advance_stage(project, stage)
        self.save_project(project)
        return project

    def get_traceability(self, project: Project) -> TraceabilityMap:
        links: list[TraceabilityLink] = []
        all_source_ids: dict[str, str] = {}  # id -> stage
        all_target_ids: set[str] = set()

        self._collect_ids(project.vision, "vision", all_source_ids,
                          [g.id for g in project.vision.goals])

        for fr in project.requirements.functional:
            all_source_ids[fr.id] = "requirements"
            for ref in fr.traces_to:
                links.append(TraceabilityLink(
                    source_id=fr.id, source_stage="requirements",
                    target_id=ref, target_stage="vision",
                ))
                all_target_ids.add(ref)

        for nfr in project.requirements.non_functional:
            all_source_ids[nfr.id] = "requirements"
            for ref in nfr.traces_to:
                links.append(TraceabilityLink(
                    source_id=nfr.id, source_stage="requirements",
                    target_id=ref, target_stage="vision",
                ))
                all_target_ids.add(ref)

        for comp in project.architecture.components:
            all_source_ids[comp.id] = "architecture"
            for ref in comp.traces_to:
                target_stage = self._infer_stage(ref)
                links.append(TraceabilityLink(
                    source_id=comp.id, source_stage="architecture",
                    target_id=ref, target_stage=target_stage,
                ))
                all_target_ids.add(ref)

        for item in project.backlog.items:
            all_source_ids[item.id] = "backlog"
            for ref in item.traces_to:
                target_stage = self._infer_stage(ref)
                links.append(TraceabilityLink(
                    source_id=item.id, source_stage="backlog",
                    target_id=ref, target_stage=target_stage,
                ))
                all_target_ids.add(ref)

        for td in project.tests.definitions:
            all_source_ids[td.id] = "tests"
            for ref in td.traces_to:
                target_stage = self._infer_stage(ref)
                links.append(TraceabilityLink(
                    source_id=td.id, source_stage="tests",
                    target_id=ref, target_stage=target_stage,
                ))
                all_target_ids.add(ref)

        # Find orphans: source IDs that no one traces TO
        orphans = []
        for sid, sstage in all_source_ids.items():
            if sid not in all_target_ids and sstage != "tests":
                orphans.append({"id": sid, "stage": sstage})

        # Build coverage map: for each source, which items trace to it
        coverage: dict[str, list[str]] = {}
        for link in links:
            coverage.setdefault(link.target_id, []).append(link.source_id)

        return TraceabilityMap(links=links, orphans=orphans, coverage=coverage)

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _collect_ids(
        stage_obj: object,
        stage_name: str,
        registry: dict[str, str],
        ids: list[str],
    ) -> None:
        for item_id in ids:
            registry[item_id] = stage_name

    @staticmethod
    def _infer_stage(item_id: str) -> str:
        prefix = item_id.split("-")[0]
        return {
            "VG": "vision",
            "FR": "requirements",
            "NFR": "requirements",
            "AC": "architecture",
            "BL": "backlog",
            "TD": "tests",
        }.get(prefix, "unknown")

    @staticmethod
    def _advance_stage(project: Project, approved_stage: Stage) -> None:
        """Move project.current_stage forward if the approved stage is the current one."""
        from models import STAGE_ORDER
        idx = STAGE_ORDER.index(approved_stage)
        if project.current_stage == approved_stage and idx + 1 < len(STAGE_ORDER):
            project.current_stage = STAGE_ORDER[idx + 1]
