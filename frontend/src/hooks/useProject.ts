import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  cascadeStage as apiCascadeStage,
  createProject as apiCreateProject,
  getStageIssues,
  fetchProject,
  generateStage as apiGenerateStage,
  approveStage as apiApproveStage,
  generateImplement as apiGenerateImplement,
  exportImplement as apiExportImplement,
  getStageStatus,
  reviewStage as apiReviewStage,
  updateStage as apiUpdateStage,
} from "../api/project";
import {
  STAGE_LABELS,
  STAGE_ORDER,
  mapBackendStatus,
  type EditableStageData,
  type Message,
  type Project,
  type ReviewIssue,
  type StageId,
  type StageMeta,
} from "../types/project";

const STORAGE_KEY = "sdlc_project_id";
const MESSAGE_STORAGE_PREFIX = "sdlc_messages_";

function loadProjectId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}
function saveProjectId(id: string) {
  localStorage.setItem(STORAGE_KEY, id);
}
function loadMessages(projectId: string | null): Message[] {
  if (!projectId) return [];
  try {
    const raw = localStorage.getItem(`${MESSAGE_STORAGE_PREFIX}${projectId}`);
    return raw ? (JSON.parse(raw) as Message[]) : [];
  } catch {
    return [];
  }
}

function nowIso() {
  return new Date().toISOString();
}

function isStageId(value: string | null | undefined): value is StageId {
  return !!value && STAGE_ORDER.includes(value as StageId);
}

function getDownstreamStagesToCascade(project: Project, fromStage: StageId): StageId[] {
  const startIdx = STAGE_ORDER.indexOf(fromStage);
  return STAGE_ORDER.slice(startIdx + 1).filter(
    (stageId) => getStageStatus(project, stageId) !== "draft",
  );
}

function summarizeIssues(issues: ReviewIssue[]): string {
  if (issues.length === 0) return "No review issues found.";
  const errors = issues.filter((issue) => issue.severity === "error").length;
  const warnings = issues.filter((issue) => issue.severity === "warning").length;
  if (errors > 0) {
    return `Review found ${errors} error${errors > 1 ? "s" : ""} and ${warnings} warning${warnings !== 1 ? "s" : ""}.`;
  }
  return `Review found ${warnings} warning${warnings !== 1 ? "s" : ""}.`;
}

export function useProject() {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState<string | null>(loadProjectId);
  const [messages, setMessages] = useState<Message[]>(() => loadMessages(loadProjectId()));
  const [activityLabel, setActivityLabel] = useState<string>("Ready");
  const [activeStageAction, setActiveStageAction] = useState<StageId | null>(null);

  const projectQueryKey = ["project", projectId];

  const {
    data: project,
    isLoading,
    isError,
  } = useQuery<Project>({
    queryKey: projectQueryKey,
    queryFn: () => fetchProject(projectId!),
    enabled: !!projectId,
  });

  useEffect(() => {
    if (!projectId) return;
    localStorage.setItem(
      `${MESSAGE_STORAGE_PREFIX}${projectId}`,
      JSON.stringify(messages),
    );
  }, [messages, projectId]);

  const addMessage = useCallback(
    (role: Message["role"], content: string) => {
      setMessages((prev) => [
        ...prev,
        { id: `m-${Date.now()}`, role, content, createdAt: nowIso() },
      ]);
    },
    [],
  );

  const setCachedProject = useCallback(
    (nextProject: Project) => {
      queryClient.setQueryData(["project", nextProject.id], nextProject);
    },
    [queryClient],
  );

  // -- Create project from idea -----------------------------------------------

  const createProjectMutation = useMutation({
    mutationFn: async (idea: string) => {
      addMessage("user", idea);
      addMessage("system", "Creating your project and generating the initial vision...");
      setActivityLabel("Creating project");

      const proj = await apiCreateProject(idea, "");
      saveProjectId(proj.id);
      setProjectId(proj.id);
      setCachedProject(proj);

      setActivityLabel("Generating vision");
      setActiveStageAction("vision");
      const genResult = await apiGenerateStage(proj.id, "vision");
      setCachedProject(genResult.project);

      addMessage(
        "assistant",
        "Vision draft is ready for review. Open the Vision card on the right to edit it, then save changes or approve it.",
      );
      setActivityLabel("Ready");
      setActiveStageAction(null);
      return genResult.project;
    },
    onError: (err) => {
      setActivityLabel("Error");
      setActiveStageAction(null);
      addMessage("system", `Error: ${(err as Error).message}`);
    },
  });

  // -- Generate a stage -------------------------------------------------------

  const generateStageMutation = useMutation({
    mutationFn: async (stage: StageId) => {
      setActivityLabel(`Generating ${STAGE_LABELS[stage]}`);
      setActiveStageAction(stage);
      addMessage("system", `Generating ${STAGE_LABELS[stage]}...`);

      const result = await apiGenerateStage(projectId!, stage);
      setCachedProject(result.project);

      const issueCount = result.issues.length;
      if (issueCount > 0) {
        addMessage(
          "assistant",
          `${STAGE_LABELS[stage]} generated with ${issueCount} review issue${issueCount > 1 ? "s" : ""}. Please review and approve when ready.`,
        );
      } else {
        addMessage(
          "assistant",
          `${STAGE_LABELS[stage]} generated cleanly. Review it on the right, then approve to continue.`,
        );
      }
      setActivityLabel("Ready");
      setActiveStageAction(null);
      return result;
    },
    onError: (err) => {
      setActivityLabel("Error");
      setActiveStageAction(null);
      addMessage("system", `Generation failed: ${(err as Error).message}`);
    },
  });

  // -- Approve a stage --------------------------------------------------------

  const approveStageMutation = useMutation({
    mutationFn: async (stage: StageId) => {
      setActivityLabel(`Approving ${STAGE_LABELS[stage]}`);
      setActiveStageAction(stage);
      const updated = await apiApproveStage(projectId!, stage);
      setCachedProject(updated);
      addMessage("assistant", `${STAGE_LABELS[stage]} approved.`);
      setActivityLabel("Ready");
      setActiveStageAction(null);
      return updated;
    },
    onError: (err) => {
      setActivityLabel("Error");
      setActiveStageAction(null);
      addMessage("system", `Approval failed: ${(err as Error).message}`);
    },
  });

  // -- Save edits / review / cascade ------------------------------------------

  const saveStageMutation = useMutation({
    mutationFn: async ({
      stage,
      data,
    }: {
      stage: StageId;
      data: EditableStageData;
    }) => {
      setActivityLabel(`Saving ${STAGE_LABELS[stage]} changes`);
      setActiveStageAction(stage);
      addMessage("system", `Saving ${STAGE_LABELS[stage]} changes...`);

      const updated = await apiUpdateStage(projectId!, stage, data);
      setCachedProject(updated);

      setActivityLabel(`Reviewing ${STAGE_LABELS[stage]}`);
      const review = await apiReviewStage(projectId!, stage);
      let latestProject = await fetchProject(projectId!);
      setCachedProject(latestProject);

      const downstreamStages = getDownstreamStagesToCascade(latestProject, stage);
      let cascadedStages: StageId[] = [];

      if (downstreamStages.length > 0) {
        setActivityLabel(`Running cascade from ${STAGE_LABELS[stage]}`);
        addMessage(
          "system",
          `Regenerating downstream stages: ${downstreamStages
            .map((id) => STAGE_LABELS[id])
            .join(", ")}...`,
        );
        const cascaded = await apiCascadeStage(projectId!, stage);
        latestProject = cascaded.project;
        setCachedProject(latestProject);
        cascadedStages = Object.keys(cascaded.cascadeResults).filter((id): id is StageId =>
          isStageId(id),
        );
      }

      setActivityLabel("Ready");
      setActiveStageAction(null);

      addMessage(
        "assistant",
        `${STAGE_LABELS[stage]} updated. ${summarizeIssues(review.issues)}${
          cascadedStages.length > 0
            ? ` Cascaded: ${cascadedStages.map((id) => STAGE_LABELS[id]).join(", ")}.`
            : ""
        }`,
      );

      return {
        project: latestProject,
        issues: review.issues,
        cascadedStages,
      };
    },
    onError: (err) => {
      setActivityLabel("Error");
      setActiveStageAction(null);
      addMessage("system", `Saving changes failed: ${(err as Error).message}`);
    },
  });

  // -- Generate implement prompt ----------------------------------------------

  const implementMutation = useMutation({
    mutationFn: async () => {
      setActivityLabel("Building implementation prompt");
      addMessage("system", "Building the implementation prompt...");
      const updated = await apiGenerateImplement(projectId!);
      setCachedProject(updated);
      addMessage(
        "assistant",
        "Implementation prompt is ready! You can copy it from the plan panel.",
      );
      setActivityLabel("Ready");
      return updated;
    },
    onError: (err) => {
      setActivityLabel("Error");
      addMessage("system", `Implement failed: ${(err as Error).message}`);
    },
  });

  // -- Export implement prompt ------------------------------------------------

  const exportMutation = useMutation({
    mutationFn: async (format: "markdown" | "json") => {
      return apiExportImplement(projectId!, format);
    },
  });

  const currentStage: StageId | null = useMemo(() => {
    if (!project || !isStageId(project.currentStage)) return null;
    return project.currentStage;
  }, [project]);

  // -- Send chat message (triggers appropriate backend action) ----------------

  const handleSendMessage = useCallback(
    (content: string) => {
      if (!content.trim()) return;

      if (!projectId) {
        createProjectMutation.mutate(content);
        return;
      }

      addMessage("user", content);
      addMessage(
        "system",
        `Refinement now happens in the stage cards on the right. Open the ${
          currentStage ? STAGE_LABELS[currentStage] : "current"
        } card, click Edit, then Save changes to re-review and cascade updates.`,
      );
    },
    [projectId, addMessage, createProjectMutation, currentStage],
  );

  // -- Stage metadata ---------------------------------------------------------

  const stages: StageMeta[] = useMemo(
    () =>
      project
        ? STAGE_ORDER.map((id) => {
            const issues = getStageIssues(project, id);
            const highestSeverity = issues.find((issue) => issue.severity === "error")
              ? "error"
              : issues.find((issue) => issue.severity === "warning")
                ? "warning"
                : issues[0]?.severity;

            return {
              id,
              label: STAGE_LABELS[id],
              status: mapBackendStatus(getStageStatus(project, id)),
              issueCount: issues.length,
              issueSeverity: highestSeverity,
            };
          })
        : STAGE_ORDER.map((id, index) => ({
            id,
            label: STAGE_LABELS[id],
            status: index === 0 ? ("in_progress" as const) : ("pending" as const),
            issueCount: 0,
            issueSeverity: undefined,
          })),
    [project],
  );

  // -- Reset project ----------------------------------------------------------

  const resetProject = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    if (projectId) {
      localStorage.removeItem(`${MESSAGE_STORAGE_PREFIX}${projectId}`);
    }
    setProjectId(null);
    setMessages([]);
    queryClient.clear();
  }, [projectId, queryClient]);

  const isBusy =
    createProjectMutation.isPending ||
    generateStageMutation.isPending ||
    approveStageMutation.isPending ||
    saveStageMutation.isPending ||
    implementMutation.isPending;

  return {
    project,
    projectId,
    isLoading: isLoading && !!projectId,
    isError,
    isGenerating: isBusy,
    activityLabel,
    activeStageAction,
    messages,
    stages,
    currentStage,
    sendMessage: handleSendMessage,
    generateStage: (stage: StageId) => generateStageMutation.mutate(stage),
    approveStage: (stage: StageId) => approveStageMutation.mutate(stage),
    saveStageEdits: (stage: StageId, data: EditableStageData) =>
      saveStageMutation.mutateAsync({ stage, data }),
    generateImplement: () => implementMutation.mutate(),
    exportImplement: (format: "markdown" | "json") =>
      exportMutation.mutateAsync(format),
    isApproving: approveStageMutation.isPending,
    isSaving: saveStageMutation.isPending,
    isSending: createProjectMutation.isPending || isBusy,
    resetProject,
  };
}
