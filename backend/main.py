from __future__ import annotations

import logging
import sys
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse

from config import ATTACHMENTS_DIR, DATA_DIR, IMPLEMENTATIONS_DIR
from models import (
    ChatRefineRequest,
    ChatRefineResponse,
    ChatMessage,
    CreateProjectRequest,
    RenameProjectRequest,
    FixIssueRequest,
    GenerateResponse,
    ImplementExportResponse,
    OperationRecord,
    OperationType,
    Project,
    ProjectAttachment,
    ProjectSummary,
    SaveStageOperationRequest,
    StartOperationRequest,
    Stage,
    StageStatus,
    TraceabilityMap,
    UpdateStageRequest,
    _now,
)
from services.pipeline import PipelineService
from services.attachments import AttachmentService
from services.operations import OperationService
from services.project import ProjectService
from services.prompt_builder import PromptBuilder
from services.repo_executor import RepoExecutorService

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ATTACHMENTS_DIR.mkdir(parents=True, exist_ok=True)
    IMPLEMENTATIONS_DIR.mkdir(parents=True, exist_ok=True)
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
attachment_service = AttachmentService()
operation_service = OperationService()
repo_executor = RepoExecutorService(project_service, prompt_builder)

GENERATABLE_STAGES = {Stage.VISION, Stage.REQUIREMENTS, Stage.ARCHITECTURE, Stage.BACKLOG, Stage.TESTS}


# ---------------------------------------------------------------------------
# Project CRUD
# ---------------------------------------------------------------------------

@app.post("/projects", response_model=Project)
async def create_project(req: CreateProjectRequest):
    project = project_service.create_project(req)
    return project


@app.get("/projects", response_model=list[ProjectSummary])
async def list_projects():
    return project_service.list_projects()


@app.put("/projects/{project_id}/rename", response_model=Project)
async def rename_project(project_id: str, req: RenameProjectRequest):
    try:
        project = project_service.get_project(project_id)
        project.name = req.name
        project_service.save_project(project)
        return project
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.get("/projects/{project_id}", response_model=Project)
async def get_project(project_id: str):
    try:
        return project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.get("/projects/{project_id}/messages", response_model=list[ChatMessage])
async def get_project_messages(project_id: str):
    try:
        project = project_service.get_project(project_id)
        return project.conversation
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.get("/projects/{project_id}/attachments", response_model=list[ProjectAttachment])
async def get_project_attachments(project_id: str):
    try:
        project = project_service.get_project(project_id)
        return project.attachments
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")


@app.post("/projects/{project_id}/attachments", response_model=Project)
async def upload_project_attachments(
    project_id: str,
    files: list[UploadFile] = File(...),
):
    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    attachments = [await attachment_service.store_upload(project_id, upload) for upload in files]
    return project_service.add_attachments(project_id, attachments)


@app.delete("/projects/{project_id}/attachments/{attachment_id}", response_model=Project)
async def delete_project_attachment(project_id: str, attachment_id: str):
    try:
        project, removed = project_service.remove_attachment(project_id, attachment_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    attachment_service.delete_stored_file(removed.stored_path)
    return project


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


@app.post("/projects/{project_id}/operations/generate/{stage}", response_model=OperationRecord)
async def start_generate_operation(project_id: str, stage: Stage):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot generate stage: {stage.value}")

    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    def runner(progress):
        async def _run():
            project = project_service.get_project(project_id)
            updated_project, issues = await pipeline_service.run_generate_review_loop(
                project,
                stage,
                progress=progress,
            )
            return {
                "project": updated_project,
                "issues": issues,
                "statusMessage": f"{stage.value.capitalize()} generation completed",
            }

        return _run()

    return operation_service.start(
        project_id=project_id,
        operation_type=OperationType.GENERATE,
        stage=stage,
        status_message=f"Generating {stage.value}",
        runner=runner,
    )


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


@app.post("/projects/{project_id}/operations/review/{stage}", response_model=OperationRecord)
async def start_review_operation(project_id: str, stage: Stage):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot review stage: {stage.value}")

    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    def runner(progress):
        async def _run():
            project = project_service.get_project(project_id)
            issues = await pipeline_service.run_review(project, stage, progress=progress)
            refreshed = project_service.get_project(project_id)
            return {
                "project": refreshed,
                "issues": issues,
                "statusMessage": f"{stage.value.capitalize()} review completed",
            }

        return _run()

    return operation_service.start(
        project_id=project_id,
        operation_type=OperationType.REVIEW,
        stage=stage,
        status_message=f"Reviewing {stage.value}",
        runner=runner,
    )


@app.post("/projects/{project_id}/chat", response_model=ChatRefineResponse)
async def chat_refine(project_id: str, req: ChatRefineRequest):
    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    project_service.append_message(project, "user", req.message, save=True)
    updated_project, assistant_message, operation = await pipeline_service.run_chat_refinement(
        project=project,
        message=req.message,
        requested_stage=req.stage,
    )
    updated_project = project_service.append_message(
        updated_project,
        "assistant",
        assistant_message,
        questions=operation.questions,
        save=True,
    )
    return ChatRefineResponse(
        assistantMessage=assistant_message,
        project=updated_project,
        operation=operation,
    )


@app.post("/projects/{project_id}/operations/chat", response_model=OperationRecord)
async def start_chat_operation(project_id: str, req: StartOperationRequest):
    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    saved_project = project_service.append_message(
        project,
        "user",
        req.message,
        edited_from_id=req.edited_from_id,
        save=True,
    )

    def runner(progress):
        async def _run():
            latest_project = project_service.get_project(project_id)
            updated_project, assistant_message, operation = await pipeline_service.run_chat_refinement(
                project=latest_project,
                message=req.message,
                requested_stage=req.stage,
                progress=progress,
            )
            updated_project = project_service.append_message(
                updated_project,
                "assistant",
                assistant_message,
                questions=operation.questions,
                save=True,
            )
            operation.operation_id = record.id
            return {
                "project": updated_project,
                "assistantMessage": assistant_message,
                "operation": operation,
                "statusMessage": operation.summary or "Chat refinement completed",
            }

        return _run()

    record = operation_service.start(
        project_id=saved_project.id,
        operation_type=OperationType.CHAT,
        stage=req.stage or saved_project.current_stage,
        status_message="Preparing chat refinement",
        runner=runner,
    )
    return record


@app.post("/projects/{project_id}/operations/fix/{stage}", response_model=OperationRecord)
async def start_fix_issue_operation(project_id: str, stage: Stage, req: FixIssueRequest):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot fix stage: {stage.value}")

    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    def runner(progress):
        async def _run():
            project = project_service.get_project(project_id)
            updated_project, issues = await pipeline_service.run_fix_issue(
                project,
                stage,
                req.issue,
                progress=progress,
            )
            return {
                "project": updated_project,
                "issues": issues,
                "statusMessage": f"{stage.value.capitalize()} issue fix completed",
            }

        return _run()

    return operation_service.start(
        project_id=project_id,
        operation_type=OperationType.FIX,
        stage=stage,
        status_message=f"Fixing {stage.value}",
        runner=runner,
    )


@app.post("/projects/{project_id}/operations/save/{stage}", response_model=OperationRecord)
async def start_save_stage_operation(
    project_id: str,
    stage: Stage,
    req: SaveStageOperationRequest,
):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot save stage: {stage.value}")

    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    def runner(progress):
        async def _run():
            updated_project, issues, cascaded_stages = await pipeline_service.run_manual_stage_update(
                project_id,
                stage,
                req.data,
                progress=progress,
            )
            return {
                "project": updated_project,
                "issues": issues,
                "statusMessage": f"{stage.value.capitalize()} saved and cascaded",
                "operation": {
                    "stage": stage,
                    "action": "refine",
                    "reviewIssueCount": len(issues),
                    "cascadedStages": cascaded_stages,
                    "summary": f"Saved {stage.value} and re-reviewed downstream stages.",
                },
            }

        return _run()

    return operation_service.start(
        project_id=project_id,
        operation_type=OperationType.SAVE_STAGE,
        stage=stage,
        status_message=f"Saving {stage.value}",
        runner=runner,
    )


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


@app.post("/projects/{project_id}/operations/cascade/{stage}", response_model=OperationRecord)
async def start_cascade_operation(project_id: str, stage: Stage):
    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    def runner(progress):
        async def _run():
            project = project_service.get_project(project_id)
            updated_project, stage_issues = await pipeline_service.run_cascade(
                project,
                stage,
                progress=progress,
            )
            return {
                "project": updated_project,
                "cascadeResults": stage_issues,
                "statusMessage": f"Cascade from {stage.value} completed",
            }

        return _run()

    return operation_service.start(
        project_id=project_id,
        operation_type=OperationType.CASCADE,
        stage=stage,
        status_message=f"Planning cascade from {stage.value}",
        runner=runner,
    )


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


@app.post("/projects/{project_id}/operations/implement", response_model=OperationRecord)
async def start_implement_operation(project_id: str):
    try:
        project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    def runner(progress):
        async def _run():
            project = await repo_executor.execute(project_id, progress)
            return {
                "project": project,
                "statusMessage": (
                    f"Implementation repo ready: {project.implement.repo_url}"
                    if project.implement.repo_url
                    else "Implementation repo ready"
                ),
            }

        return _run()

    return operation_service.start(
        project_id=project_id,
        operation_type=OperationType.IMPLEMENT,
        stage=Stage.IMPLEMENT,
        status_message="Building implementation prompt",
        runner=runner,
    )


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


@app.get("/projects/{project_id}/export/{stage}")
async def export_stage(
    project_id: str,
    stage: Stage,
    format: str = Query(default="markdown", pattern="^(markdown)$"),
):
    if stage not in GENERATABLE_STAGES:
        raise HTTPException(status_code=400, detail=f"Cannot export stage: {stage.value}")

    try:
        project = project_service.get_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")

    if format != "markdown":
        raise HTTPException(status_code=400, detail="Only markdown export is supported")

    md = prompt_builder.build_stage_markdown(project, stage)
    return PlainTextResponse(content=md, media_type="text/markdown")


@app.get("/operations/{operation_id}", response_model=OperationRecord)
async def get_operation(operation_id: str):
    try:
        return operation_service.get(operation_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Operation not found")


@app.post("/operations/{operation_id}/cancel", response_model=OperationRecord)
async def cancel_operation(operation_id: str):
    try:
        return operation_service.cancel(operation_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Operation not found")


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
