export type StageId =
  | "vision"
  | "requirements"
  | "architecture"
  | "backlog"
  | "tests";

export type MessageRole = "user" | "assistant" | "system";

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

export interface PlanArtifacts {
  vision: string;
  requirements: string;
  architecture: string;
  backlog: string;
  tests: string;
}

export type AgentActivityState = "idle" | "active";

export interface AgentStatus {
  master: AgentActivityState;
  generator: AgentActivityState;
  refiner: AgentActivityState;
}

export interface ProjectState {
  id: string;
  name: string;
  currentStage: StageId;
  messages: Message[];
  plan: PlanArtifacts;
  agentStatus: AgentStatus;
}

export type StageStatus = "pending" | "in_progress" | "approved";

export interface StageMeta {
  id: StageId;
  label: string;
  status: StageStatus;
}

export const STAGE_ORDER: StageId[] = [
  "vision",
  "requirements",
  "architecture",
  "backlog",
  "tests"
];

export const STAGE_LABELS: Record<StageId, string> = {
  vision: "Vision",
  requirements: "Requirements",
  architecture: "Architecture",
  backlog: "Backlog",
  tests: "Tests"
};

