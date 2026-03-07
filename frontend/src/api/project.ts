import type {
  GenerateResponse,
  Project,
  ReviewIssue,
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

export async function listProjects(): Promise<
  { id: string; name: string; currentStage: string }[]
> {
  const res = await fetch(`${BASE}/projects`);
  return json(res);
}

export async function fetchProject(projectId: string): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${projectId}`);
  return json(res);
}

export async function createProject(
  idea: string,
  name: string = "",
): Promise<Project> {
  const res = await fetch(`${BASE}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idea, name }),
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
