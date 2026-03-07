from __future__ import annotations

import logging
import sys
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse

from config import DATA_DIR
from models import (
    CreateProjectRequest,
    GenerateResponse,
    ImplementExportResponse,
    Project,
    Stage,
    StageStatus,
    TraceabilityMap,
    UpdateStageRequest,
    _now,
)
from services.pipeline import PipelineService
from services.project import ProjectService
from services.prompt_builder import PromptBuilder

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    logger.info("Data directory: %s", DATA_DIR.resolve())
    yield


app = FastAPI(
    title="SDLC Planning Tool",
    description="AI-powered planning pipeline: Idea → Vision → Requirements → Architecture → Backlog → Tests → Implement",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

project_service = ProjectService()
pipeline_service = PipelineService(project_service)
prompt_builder = PromptBuilder()

GENERATABLE_STAGES = {Stage.VISION, Stage.REQUIREMENTS, Stage.ARCHITECTURE, Stage.BACKLOG, Stage.TESTS}


# ---------------------------------------------------------------------------
# Project CRUD
# ---------------------------------------------------------------------------

@app.post("/projects", response_model=Project)
async def create_project(req: CreateProjectRequest):
    project = project_service.create_project(req)
    return project


@app.get("/projects", response_model=list[dict])
async def list_projects():
    return project_service.list_projects()


@app.get("/projects/{project_id}", response_model=Project)
async def get_project(project_id: str):
    try:
        return project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


# ---------------------------------------------------------------------------
# Generation & Review
# ---------------------------------------------------------------------------

@app.post("/projects/{project_id}/generate/{stage}", response_model=GenerateResponse)
async def generate_stage(project_id: str, stage: Stage):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot generate stage: {stage.value}")

    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    project, issues = await pipeline_service.run_generate_review_loop(project, stage)
    return GenerateResponse(project=project, issues=issues)


@app.post("/projects/{project_id}/review/{stage}")
async def review_stage(project_id: str, stage: Stage):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot review stage: {stage.value}")

    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    issues = await pipeline_service.run_review(project, stage)
    return {"issues": [i.model_dump(by_alias=True) for i in issues]}


# ---------------------------------------------------------------------------
# Human edits / approval
# ---------------------------------------------------------------------------

@app.put("/projects/{project_id}/{stage}", response_model=Project)
async def update_stage(project_id: str, stage: Stage, req: UpdateStageRequest):
    try:
        project = project_service.update_stage(
            project_id, stage, req.data, approve=req.approve
        )
        return project
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


# ---------------------------------------------------------------------------
# Cascade
# ---------------------------------------------------------------------------

@app.post("/projects/{project_id}/cascade/{stage}")
async def cascade_stage(project_id: str, stage: Stage):
    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    project, stage_issues = await pipeline_service.run_cascade(project, stage)

    return {
        "project": project.model_dump(by_alias=True),
        "cascadeResults": {
            s: [i.model_dump(by_alias=True) for i in issues]
            for s, issues in stage_issues.items()
        },
    }


# ---------------------------------------------------------------------------
# Traceability
# ---------------------------------------------------------------------------

@app.get("/projects/{project_id}/traceability", response_model=TraceabilityMap)
async def get_traceability(project_id: str):
    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    return project_service.get_traceability(project)


# ---------------------------------------------------------------------------
# Implementation prompt
# ---------------------------------------------------------------------------

@app.post("/projects/{project_id}/implement", response_model=Project)
async def generate_implement(project_id: str):
    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    prompt_md = prompt_builder.generate_prompt(project)
    project.implement.prompt = prompt_md
    project.implement.status = StageStatus.APPROVED
    project.implement.generated_at = _now()
    project.current_stage = Stage.IMPLEMENT
    project_service.save_project(project)
    return project


@app.get("/projects/{project_id}/implement/export")
async def export_implement(
    project_id: str,
    format: str = Query(default="markdown", pattern="^(markdown|json)$"),
):
    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    if format == "json":
        data = prompt_builder.build_json(project)
        return JSONResponse(content=data)

    md = prompt_builder.build_markdown(project)
    return PlainTextResponse(content=md, media_type="text/markdown")


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
