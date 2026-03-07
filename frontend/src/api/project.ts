import {
  type Message,
  type MessageRole,
  type ProjectState,
  type StageId,
  STAGE_ORDER
} from "../types/project";

const DEMO_PROJECT_ID = "demo-project";

let inMemoryProject: ProjectState | null = null;

function nowIso() {
  return new Date().toISOString();
}

function createInitialProject(): ProjectState {
  const initialMessages: Message[] = [
    {
      id: "m-1",
      role: "user",
      content:
        "We need a small internal web app where a team can create tasks, assign owners, set due dates, track status, and get reminders.",
      createdAt: nowIso()
    },
    {
      id: "m-2",
      role: "assistant",
      content:
        "Got it. I created an initial vision and requirements draft. You can refine these via chat and move through the SDLC stages on the left.",
      createdAt: nowIso()
    }
  ];

  return {
    id: DEMO_PROJECT_ID,
    name: "Task Tracker Demo",
    currentStage: "requirements",
    messages: initialMessages,
    plan: {
      vision:
        "A concise problem statement, target users, value proposition, success metrics, and 4–6 high-level goals for the Task Tracker.",
      requirements:
        "A prioritized list of functional and non-functional requirements, each linked back to vision goals. Examples: create tasks, assign owners, due dates, status changes, reminders.",
      architecture:
        "A simple architecture sketch describing the frontend, backend (FastAPI), data model, and key services like task service and notification service.",
      backlog:
        "A small backlog of implementation stories with acceptance criteria (e.g., 'Create task API', 'Task list UI', 'Reminder scheduler').",
      tests:
        "A handful of BDD-style test scenarios that validate the most important flows end-to-end."
    },
    agentStatus: {
      master: "active",
      generator: "idle",
      refiner: "idle"
    }
  };
}

async function simulateLatency() {
  await new Promise((resolve) => setTimeout(resolve, 300));
}

export async function fetchProject(
  projectId: string = DEMO_PROJECT_ID
): Promise<ProjectState> {
  await simulateLatency();
  if (!inMemoryProject || inMemoryProject.id !== projectId) {
    inMemoryProject = createInitialProject();
  }
  return inMemoryProject;
}

interface SendMessageInput {
  projectId?: string;
  content: string;
  role?: MessageRole;
}

export async function sendMessage(
  input: SendMessageInput
): Promise<ProjectState> {
  const project = await fetchProject(input.projectId ?? DEMO_PROJECT_ID);
  const userRole: MessageRole = input.role ?? "user";
  const nextMessages: Message[] = [
    ...project.messages,
    {
      id: `m-${project.messages.length + 1}`,
      role: userRole,
      content: input.content,
      createdAt: nowIso()
    }
  ];

  // Simple canned assistant response so the chat feels alive.
  const lastStage = project.currentStage;
  nextMessages.push({
    id: `m-${nextMessages.length + 1}`,
    role: "assistant",
    content: `Thanks, I updated the ${lastStage} stage. You can continue refining or move on using the rail on the left.`,
    createdAt: nowIso()
  });

  inMemoryProject = {
    ...project,
    messages: nextMessages
  };

  await simulateLatency();
  return inMemoryProject;
}

export async function setStage(
  stage: StageId,
  projectId: string = DEMO_PROJECT_ID
): Promise<ProjectState> {
  const project = await fetchProject(projectId);
  inMemoryProject = {
    ...project,
    currentStage: stage
  };
  await simulateLatency();
  return inMemoryProject;
}

export function deriveStageStatus(
  currentStage: StageId
): Record<StageId, "pending" | "in_progress" | "approved"> {
  const currentIndex = STAGE_ORDER.indexOf(currentStage);
  const statusByStage: Record<StageId, "pending" | "in_progress" | "approved"> =
    {
      vision: "pending",
      requirements: "pending",
      architecture: "pending",
      backlog: "pending",
      tests: "pending"
    };

  STAGE_ORDER.forEach((stageId, index) => {
    if (index < currentIndex) {
      statusByStage[stageId] = "approved";
    } else if (index === currentIndex) {
      statusByStage[stageId] = "in_progress";
    } else {
      statusByStage[stageId] = "pending";
    }
  });

  return statusByStage;
}

