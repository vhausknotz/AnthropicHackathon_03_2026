// ---------------------------------------------------------------------------
// Enums / literals
// ---------------------------------------------------------------------------

export type StageId =
  | "vision"
  | "requirements"
  | "architecture"
  | "backlog"
  | "tests";

export type BackendStageStatus = "draft" | "in_review" | "approved";
export type StageStatus = "pending" | "in_progress" | "approved";

export function mapBackendStatus(s: BackendStageStatus): StageStatus {
  if (s === "approved") return "approved";
  if (s === "in_review") return "in_progress";
  return "pending";
}

export type MessageRole = "user" | "assistant" | "system";

// ---------------------------------------------------------------------------
// Chat (client-side only — backend has no messages concept)
// ---------------------------------------------------------------------------

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Review issues
// ---------------------------------------------------------------------------

export interface ReviewIssue {
  type: "gap" | "conflict" | "redundancy" | "alignment";
  severity: "error" | "warning" | "info";
  message: string;
  affectedItems: string[];
}

// ---------------------------------------------------------------------------
// Item models (with IDs + tracesTo)
// ---------------------------------------------------------------------------

export interface VisionGoal {
  id: string;
  description: string;
}

export interface FunctionalRequirement {
  id: string;
  title: string;
  description: string;
  priority: string;
  tracesTo: string[];
}

export interface NonFunctionalRequirement {
  id: string;
  title: string;
  description: string;
  priority: string;
  tracesTo: string[];
}

export interface ArchitectureComponent {
  id: string;
  name: string;
  description: string;
  techStack: string;
  tracesTo: string[];
}

export interface BacklogItem {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  storyPoints: number;
  tracesTo: string[];
}

export interface TestDefinition {
  id: string;
  title: string;
  type: string;
  scenario: string;
  tracesTo: string[];
}

// ---------------------------------------------------------------------------
// Stage models (match backend JSON aliases)
// ---------------------------------------------------------------------------

export interface Idea {
  description: string;
  documents: string[];
  createdAt: string;
}

export interface Vision {
  status: BackendStageStatus;
  problemStatement: string;
  targetUsers: string[];
  valueProposition: string;
  successMetrics: string[];
  goals: VisionGoal[];
  reviewIssues: ReviewIssue[];
  createdAt: string;
  approvedAt: string | null;
}

export interface Requirements {
  status: BackendStageStatus;
  functional: FunctionalRequirement[];
  nonFunctional: NonFunctionalRequirement[];
  reviewIssues: ReviewIssue[];
  createdAt: string;
  approvedAt: string | null;
}

export interface Architecture {
  status: BackendStageStatus;
  components: ArchitectureComponent[];
  dataModel: Record<string, unknown>;
  diagram: string;
  reviewIssues: ReviewIssue[];
  createdAt: string;
  approvedAt: string | null;
}

export interface Backlog {
  status: BackendStageStatus;
  items: BacklogItem[];
  reviewIssues: ReviewIssue[];
  createdAt: string;
  approvedAt: string | null;
}

export interface Tests {
  status: BackendStageStatus;
  definitions: TestDefinition[];
  reviewIssues: ReviewIssue[];
  createdAt: string;
  approvedAt: string | null;
}

export interface Implement {
  status: BackendStageStatus;
  prompt: string;
  exportFormats: string[];
  generatedAt: string | null;
}

// ---------------------------------------------------------------------------
// Root project (matches backend Project JSON)
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  name: string;
  currentStage: string;
  idea: Idea;
  vision: Vision;
  requirements: Requirements;
  architecture: Architecture;
  backlog: Backlog;
  tests: Tests;
  implement: Implement;
}

// ---------------------------------------------------------------------------
// API response types
// ---------------------------------------------------------------------------

export interface GenerateResponse {
  project: Project;
  issues: ReviewIssue[];
}

export interface TraceabilityLink {
  source_id: string;
  source_stage: string;
  target_id: string;
  target_stage: string;
}

export interface TraceabilityMap {
  links: TraceabilityLink[];
  orphans: { id: string; stage: string }[];
  coverage: Record<string, string[]>;
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

export interface StageMeta {
  id: StageId;
  label: string;
  status: StageStatus;
  issueCount: number;
  issueSeverity?: ReviewIssue["severity"];
}

export type EditableStageData =
  | Omit<Vision, "status" | "reviewIssues" | "createdAt" | "approvedAt">
  | Omit<Requirements, "status" | "reviewIssues" | "createdAt" | "approvedAt">
  | Omit<Architecture, "status" | "reviewIssues" | "createdAt" | "approvedAt">
  | Omit<Backlog, "status" | "reviewIssues" | "createdAt" | "approvedAt">
  | Omit<Tests, "status" | "reviewIssues" | "createdAt" | "approvedAt">;

export const STAGE_ORDER: StageId[] = [
  "vision",
  "requirements",
  "architecture",
  "backlog",
  "tests",
];

export const STAGE_LABELS: Record<StageId, string> = {
  vision: "Vision",
  requirements: "Requirements",
  architecture: "Architecture",
  backlog: "Backlog",
  tests: "Tests",
};
