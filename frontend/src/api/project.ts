import type {
  ChatRefineResponse,
  GenerateResponse,
  OperationRecord,
  Project,
  ProjectAttachment,
  ProjectSummary,
  ReviewIssue,
  ProjectStageId,
  StageId,
  TraceabilityMap,
} from "../types/project";

const BASE = "/api";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}: ${body}`);
  }
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Project CRUD
// ---------------------------------------------------------------------------

export async function listProjects(): Promise<ProjectSummary[]> {
  const res = await fetch(`${BASE}/projects`);
  return json(res);
}

export async function fetchProject(projectId: string): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${projectId}`);
  return json(res);
}

export async function createProject(
  idea: string = "",
  name: string = "",
): Promise<Project> {
  const res = await fetch(`${BASE}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idea, name }),
  });
  return json(res);
}

export async function uploadProjectAttachments(
  projectId: string,
  files: File[],
): Promise<Project> {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }
  const res = await fetch(`${BASE}/projects/${projectId}/attachments`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Project>;
}

export async function renameProject(projectId: string, name: string): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${projectId}/rename`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Project>;
}

export async function fetchProjectAttachments(
  projectId: string,
): Promise<ProjectAttachment[]> {
  const res = await fetch(`${BASE}/projects/${projectId}/attachments`);
  return json(res);
}

export async function deleteProjectAttachment(
  projectId: string,
  attachmentId: string,
): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${projectId}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
  return json(res);
}

// ---------------------------------------------------------------------------
// Generation & Review
// ---------------------------------------------------------------------------

export async function generateStage(
  projectId: string,
  stage: StageId,
): Promise<GenerateResponse> {
  const res = await fetch(`${BASE}/projects/${projectId}/generate/${stage}`, {
    method: "POST",
  });
  return json(res);
}

export async function reviewStage(
  projectId: string,
  stage: StageId,
): Promise<{ issues: ReviewIssue[] }> {
  const res = await fetch(`${BASE}/projects/${projectId}/review/${stage}`, {
    method: "POST",
  });
  return json(res);
}

export async function chatRefine(
  projectId: string,
  message: string,
  stage?: ProjectStageId,
): Promise<ChatRefineResponse> {
  const res = await fetch(`${BASE}/projects/${projectId}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, stage }),
  });
  return json(res);
}

export async function startChatOperation(
  projectId: string,
  message: string,
  stage?: ProjectStageId,
  editedFromId?: string | null,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, stage, editedFromId }),
  });
  return json(res);
}

export async function startFixIssueOperation(
  projectId: string,
  stage: StageId,
  issue: ReviewIssue,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/fix/${stage}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ issue }),
  });
  return json(res);
}

// ---------------------------------------------------------------------------
// Human edits / approval
// ---------------------------------------------------------------------------

export async function updateStage(
  projectId: string,
  stage: StageId,
  data: Record<string, unknown>,
  approve: boolean = false,
): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${projectId}/${stage}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data, approve }),
  });
  return json(res);
}

export async function approveStage(
  projectId: string,
  stage: StageId,
): Promise<Project> {
  return updateStage(projectId, stage, {}, true);
}

export async function startGenerateOperation(
  projectId: string,
  stage: StageId,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/generate/${stage}`, {
    method: "POST",
  });
  return json(res);
}

export async function startReviewOperation(
  projectId: string,
  stage: StageId,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/review/${stage}`, {
    method: "POST",
  });
  return json(res);
}

// ---------------------------------------------------------------------------
// Cascade
// ---------------------------------------------------------------------------

export async function cascadeStage(
  projectId: string,
  stage: StageId,
): Promise<{ project: Project; cascadeResults: Record<string, ReviewIssue[]> }> {
  const res = await fetch(`${BASE}/projects/${projectId}/cascade/${stage}`, {
    method: "POST",
  });
  return json(res);
}

export async function startCascadeOperation(
  projectId: string,
  stage: StageId,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/cascade/${stage}`, {
    method: "POST",
  });
  return json(res);
}

export async function startSaveStageOperation(
  projectId: string,
  stage: StageId,
  data: Record<string, unknown>,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/save/${stage}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data }),
  });
  return json(res);
}

// ---------------------------------------------------------------------------
// Traceability
// ---------------------------------------------------------------------------

export async function getTraceability(
  projectId: string,
): Promise<TraceabilityMap> {
  const res = await fetch(`${BASE}/projects/${projectId}/traceability`);
  return json(res);
}

// ---------------------------------------------------------------------------
// Implement
// ---------------------------------------------------------------------------

export async function generateImplement(
  projectId: string,
): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${projectId}/implement`, {
    method: "POST",
  });
  return json(res);
}

export async function startImplementOperation(
  projectId: string,
): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/projects/${projectId}/operations/implement`, {
    method: "POST",
  });
  return json(res);
}

export async function fetchOperation(operationId: string): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/operations/${operationId}`);
  return json(res);
}

export async function cancelOperation(operationId: string): Promise<OperationRecord> {
  const res = await fetch(`${BASE}/operations/${operationId}/cancel`, {
    method: "POST",
  });
  return json(res);
}

export async function exportImplement(
  projectId: string,
  format: "markdown" | "json" = "markdown",
): Promise<string> {
  const res = await fetch(
    `${BASE}/projects/${projectId}/implement/export?format=${format}`,
  );
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.text();
}

export async function exportStage(
  projectId: string,
  stage: StageId,
  format: "markdown" = "markdown",
): Promise<string> {
  const res = await fetch(`${BASE}/projects/${projectId}/export/${stage}?format=${format}`);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.text();
}

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

export function getStageStatus(
  project: Project,
  stageId: StageId,
): "draft" | "in_review" | "approved" {
  const stage = project[stageId];
  if ("status" in stage) return stage.status;
  return "draft";
}

export function getStageIssues(project: Project, stageId: StageId): ReviewIssue[] {
  const stage = project[stageId];
  if ("reviewIssues" in stage) return stage.reviewIssues;
  return [];
}
