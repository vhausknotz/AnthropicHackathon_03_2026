// ---------------------------------------------------------------------------
// Enums / literals
// ---------------------------------------------------------------------------

export type StageId =
  | "vision"
  | "requirements"
  | "architecture"
  | "backlog"
  | "tests";
export type ProjectStageId = "idea" | StageId | "implement";

export type BackendStageStatus = "draft" | "in_review" | "approved";
export type StageStatus = "pending" | "in_progress" | "approved";
export type OperationType =
  | "chat"
  | "generate"
  | "review"
  | "cascade"
  | "implement"
  | "fix"
  | "save_stage";
export type OperationStatus =
  | "running"
  | "completed"
  | "cancel_requested"
  | "cancelled"
  | "failed";
export type ImplementRunStatus =
  | "idle"
  | "running"
  | "completed"
  | "cancelled"
  | "failed";

export function mapBackendStatus(s: BackendStageStatus): StageStatus {
  if (s === "approved") return "approved";
  if (s === "in_review") return "in_progress";
  return "pending";
}

export type MessageRole = "user" | "assistant" | "system";

// ---------------------------------------------------------------------------
// Chat / attachments
// ---------------------------------------------------------------------------

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  editedFromId?: string | null;
  superseded?: boolean;
  questions?: ChatQuestion[];
  pending?: boolean;
}

export interface ChatQuestionOption {
  id: string;
  label: string;
}

export interface ChatQuestion {
  id: string;
  prompt: string;
  options: ChatQuestionOption[];
  allowMultiple?: boolean;
  allowCustom?: boolean;
}

export interface ProjectAttachment {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  storedPath: string;
  extractedText: string;
  promptContext: string;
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
  repoUrl: string;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  lastCommitSha: string;
  runStatus: ImplementRunStatus;
  runStartedAt: string | null;
  runFinishedAt: string | null;
  workspacePath: string;
  lastError: string;
  logs: string;
}

// ---------------------------------------------------------------------------
// Root project (matches backend Project JSON)
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  currentStage: ProjectStageId;
  idea: Idea;
  conversation: Message[];
  attachments: ProjectAttachment[];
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

export interface ProjectSummary {
  id: string;
  name: string;
  currentStage: ProjectStageId;
  updatedAt: string;
  lastMessagePreview: string;
  attachmentCount: number;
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

export interface ChatOperation {
  stage: ProjectStageId;
  action: "generate" | "refine" | "guide" | "fix";
  operationId?: string | null;
  reviewIssueCount: number;
  cascadedStages: StageId[];
  summary: string;
  questions?: ChatQuestion[];
}

export interface ChatRefineResponse {
  assistantMessage: string;
  project: Project;
  operation: ChatOperation;
}

export interface OperationRecord {
  id: string;
  projectId: string;
  type: OperationType;
  status: OperationStatus;
  stage: ProjectStageId | null;
  createdAt: string;
  updatedAt: string;
  statusMessage: string;
  errorMessage?: string | null;
  assistantMessage?: string | null;
  project?: Project | null;
  issues: ReviewIssue[];
  cascadeResults: Record<string, ReviewIssue[]>;
  operation?: ChatOperation | null;
}

export type EditableStageData = Vision | Requirements | Architecture | Backlog | Tests;
export type EditableStageMap = {
  vision: Vision;
  requirements: Requirements;
  architecture: Architecture;
  backlog: Backlog;
  tests: Tests;
};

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

export function formatProjectStage(stage: ProjectStageId): string {
  if (stage === "idea") return "Idea";
  if (stage === "implement") return "Implement";
  return STAGE_LABELS[stage];
}
