import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveStage as apiApproveStage,
  cancelOperation as apiCancelOperation,
  cascadeStage as apiCascadeStage,
  exportImplement as apiExportImplement,
  fetchOperation as apiFetchOperation,
  fetchProject as apiFetchProject,
  getStageIssues,
  getStageStatus,
  listProjects as apiListProjects,
  reviewStage as apiReviewStage,
  startChatOperation as apiStartChatOperation,
  startGenerateOperation as apiStartGenerateOperation,
  startImplementOperation as apiStartImplementOperation,
  updateStage as apiUpdateStage,
  uploadProjectAttachments as apiUploadProjectAttachments,
  createProject as apiCreateProject,
} from "../api/project";
import {
  STAGE_LABELS,
  STAGE_ORDER,
  formatProjectStage,
  mapBackendStatus,
  type ChatOperation,
  type EditableStageData,
  type Message,
  type OperationRecord,
  type Project,
  type ProjectSummary,
  type ProjectStageId,
  type ReviewIssue,
  type StageId,
  type StageMeta,
} from "../types/project";

function nowIso() {
  return new Date().toISOString();
}

function isStageId(value: string | null | undefined): value is StageId {
  return !!value && STAGE_ORDER.includes(value as StageId);
}

function readProjectIdFromUrl(): string | null {
  const pathMatch = window.location.pathname.match(/^\/projects\/([^/]+)$/);
  if (pathMatch) return decodeURIComponent(pathMatch[1]);
  const params = new URLSearchParams(window.location.search);
  return params.get("project");
}

function writeProjectIdToUrl(projectId: string | null, replace = false) {
  const url = new URL(window.location.href);
  url.search = "";
  url.pathname = projectId ? `/projects/${projectId}` : "/";
  const method = replace ? "replaceState" : "pushState";
  window.history[method]({}, "", url);
  window.dispatchEvent(new Event("cursor:navigation"));
}

function createLocalMessage(
  role: Message["role"],
  content: string,
  extra: Partial<Message> = {},
): Message {
  return {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    content,
    createdAt: nowIso(),
    ...extra,
  };
}

function summarizeIssues(stage: StageId, issues: ReviewIssue[]): string {
  if (issues.length === 0) return `${STAGE_LABELS[stage]} generated cleanly.`;
  return `${STAGE_LABELS[stage]} generated with ${issues.length} review issue${issues.length === 1 ? "" : "s"}.`;
}

export function useProject() {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState<string | null>(readProjectIdFromUrl);
  const [activityLabel, setActivityLabel] = useState("Ready");
  const [activeStageAction, setActiveStageAction] = useState<StageId | null>(null);
  const [lastChatOperation, setLastChatOperation] = useState<
    (ChatOperation & { at: string }) | null
  >(null);
  const [localMessages, setLocalMessages] = useState<Message[]>([]);
  const [composerValue, setComposerValue] = useState("");
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [activeOperationId, setActiveOperationId] = useState<string | null>(null);
  const [activePromptMessageId, setActivePromptMessageId] = useState<string | null>(null);

  const syncProjectSelection = useCallback((nextProjectId: string | null, replace = false) => {
    setProjectId(nextProjectId);
    writeProjectIdToUrl(nextProjectId, replace);
  }, []);

  useEffect(() => {
    const onPopState = () => setProjectId(readProjectIdFromUrl());
    const onNavigate = () => setProjectId(readProjectIdFromUrl());
    window.addEventListener("popstate", onPopState);
    window.addEventListener("cursor:navigation", onNavigate);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("cursor:navigation", onNavigate);
    };
  }, []);

  useEffect(() => {
    setLocalMessages([]);
    setLastChatOperation(null);
    setActivityLabel("Ready");
    setActiveStageAction(null);
    setComposerValue("");
    setEditingMessage(null);
    setActiveOperationId(null);
    setActivePromptMessageId(null);
  }, [projectId]);

  const projectListQuery = useQuery<ProjectSummary[]>({
    queryKey: ["projects"],
    queryFn: apiListProjects,
  });

  const projectSummaries = projectListQuery.data ?? [];

  const {
    data: project,
    isLoading,
    isError,
  } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: () => apiFetchProject(projectId!),
    enabled: !!projectId,
  });

  const currentStage: StageId | null = useMemo(() => {
    if (!project || !isStageId(project.currentStage)) return null;
    return project.currentStage;
  }, [project]);

  const messages = useMemo(
    () => [...(project?.conversation ?? []), ...localMessages],
    [localMessages, project?.conversation],
  );

  const setCachedProject = useCallback(
    (nextProject: Project) => {
      queryClient.setQueryData(["project", nextProject.id], nextProject);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    [queryClient],
  );

  const createNewProjectMutation = useMutation({
    mutationFn: async () => {
      setActivityLabel("Creating new project");
      const created = await apiCreateProject("", "");
      setCachedProject(created);
      syncProjectSelection(created.id);
      return created;
    },
    onSuccess: () => setActivityLabel("Ready"),
    onError: (err) => {
      setActivityLabel("Error");
      setLocalMessages([
        createLocalMessage("system", `Project creation failed: ${(err as Error).message}`),
      ]);
    },
  });

  const ensureProject = useCallback(async (): Promise<string> => {
    if (projectId) return projectId;
    const created = await createNewProjectMutation.mutateAsync();
    return created.id;
  }, [createNewProjectMutation, projectId]);

  const operationQuery = useQuery<OperationRecord>({
    queryKey: ["operation", activeOperationId],
    queryFn: () => apiFetchOperation(activeOperationId!),
    enabled: !!activeOperationId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status || status === "running" || status === "cancel_requested") return 1000;
      return false;
    },
  });

  const activeOperation = operationQuery.data ?? null;
  const operationRunning =
    activeOperation?.status === "running" || activeOperation?.status === "cancel_requested";

  useEffect(() => {
    if (!activeOperation || operationRunning) return;

    const completedOperation = activeOperation;
    setActiveOperationId(null);
    setActiveStageAction(null);

    const finish = async () => {
      if (completedOperation.project) {
        setCachedProject(completedOperation.project);
      } else if (completedOperation.projectId) {
        try {
          const refreshed = await apiFetchProject(completedOperation.projectId);
          setCachedProject(refreshed);
        } catch {
          // Ignore refresh failures after terminal operations.
        }
      }

      if (completedOperation.status === "completed") {
        if (completedOperation.type === "chat" && completedOperation.operation) {
          setLastChatOperation({ ...completedOperation.operation, at: nowIso() });
          setLocalMessages((prev) =>
            activePromptMessageId ? prev.filter((message) => message.id !== activePromptMessageId) : prev,
          );
          setEditingMessage(null);
        } else if (completedOperation.type === "generate" && completedOperation.stage && isStageId(completedOperation.stage)) {
          setLocalMessages((prev) => [
            ...prev,
            createLocalMessage("assistant", summarizeIssues(completedOperation.stage, completedOperation.issues)),
          ]);
        } else if (completedOperation.type === "implement") {
          setLocalMessages((prev) => [
            ...prev,
            createLocalMessage("assistant", "Implementation prompt is ready. You can review it in the plan panel."),
          ]);
        } else if (completedOperation.type === "cascade") {
          setLocalMessages((prev) => [
            ...prev,
            createLocalMessage("system", completedOperation.statusMessage || "Cascade completed."),
          ]);
        } else if (completedOperation.type === "review") {
          setLocalMessages((prev) => [
            ...prev,
            createLocalMessage("system", completedOperation.statusMessage || "Review completed."),
          ]);
        }
        setActivityLabel("Ready");
      } else if (completedOperation.status === "cancelled") {
        setLocalMessages((prev) => {
          const withoutPending =
            activePromptMessageId ? prev.filter((message) => message.id !== activePromptMessageId) : prev;
          return [
            ...withoutPending,
            createLocalMessage("system", `${completedOperation.statusMessage || "Operation cancelled"}.`),
          ];
        });
        setActivityLabel("Cancelled");
      } else if (completedOperation.status === "failed") {
        setLocalMessages((prev) => {
          const withoutPending =
            activePromptMessageId ? prev.filter((message) => message.id !== activePromptMessageId) : prev;
          return [
            ...withoutPending,
            createLocalMessage(
              "system",
              `Operation failed: ${completedOperation.errorMessage || completedOperation.statusMessage || "Unknown error"}`,
            ),
          ];
        });
        setActivityLabel("Error");
      }

      setActivePromptMessageId(null);
    };

    void finish();
  }, [activeOperation, activePromptMessageId, operationRunning, setCachedProject]);

  useEffect(() => {
    if (operationRunning && activeOperation?.statusMessage) {
      setActivityLabel(activeOperation.statusMessage);
    }
  }, [activeOperation?.statusMessage, operationRunning]);

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const activeProjectId = await ensureProject();
      setActivityLabel(
        files.length === 1 ? `Uploading ${files[0].name}` : `Uploading ${files.length} files`,
      );
      const updated = await apiUploadProjectAttachments(activeProjectId, files);
      setCachedProject(updated);
      return { files, updated };
    },
    onSuccess: ({ files }) => {
      setLocalMessages((prev) => [
        ...prev,
        createLocalMessage(
          "system",
          files.length === 1
            ? `Uploaded ${files[0].name}. The backend will include it in future AI planning context.`
            : `Uploaded ${files.length} files. The backend will include them in future AI planning context.`,
        ),
      ]);
      setActivityLabel("Ready");
    },
    onError: (err) => {
      setActivityLabel("Error");
      setLocalMessages((prev) => [
        ...prev,
        createLocalMessage("system", `Upload failed: ${(err as Error).message}`),
      ]);
    },
  });

  const approveStageMutation = useMutation({
    mutationFn: async (stage: StageId) => {
      if (!projectId) throw new Error("Select a project first.");
      setActivityLabel(`Approving ${STAGE_LABELS[stage]}`);
      setActiveStageAction(stage);
      const updated = await apiApproveStage(projectId, stage);
      setCachedProject(updated);
      return { stage, updated };
    },
    onSuccess: ({ stage }) => {
      setLocalMessages((prev) => [
        ...prev,
        createLocalMessage("assistant", `${STAGE_LABELS[stage]} approved.`),
      ]);
      setActivityLabel("Ready");
      setActiveStageAction(null);
    },
    onError: (err) => {
      setActivityLabel("Error");
      setActiveStageAction(null);
      setLocalMessages((prev) => [
        ...prev,
        createLocalMessage("system", `Approval failed: ${(err as Error).message}`),
      ]);
    },
  });

  const manualEditMutation = useMutation({
    mutationFn: async ({ stage, data }: { stage: StageId; data: EditableStageData }) => {
      if (!projectId) throw new Error("Select a project first.");
      setActivityLabel(`Saving ${STAGE_LABELS[stage]} edits`);
      setActiveStageAction(stage);
      const updated = await apiUpdateStage(projectId, stage, data as Record<string, unknown>, false);
      setCachedProject(updated);
      await apiReviewStage(projectId, stage);
      const cascaded = await apiCascadeStage(projectId, stage);
      setCachedProject(cascaded.project);
      return { stage, project: cascaded.project };
    },
    onSuccess: ({ stage }) => {
      setLocalMessages((prev) => [
        ...prev,
        createLocalMessage("system", `${STAGE_LABELS[stage]} manually edited, reviewed, and cascaded.`),
      ]);
      setActivityLabel("Ready");
      setActiveStageAction(null);
    },
    onError: (err) => {
      setActivityLabel("Error");
      setActiveStageAction(null);
      setLocalMessages((prev) => [
        ...prev,
        createLocalMessage("system", `Manual edit failed: ${(err as Error).message}`),
      ]);
    },
  });

  const exportMutation = useMutation({
    mutationFn: async (format: "markdown" | "json") => {
      if (!projectId) throw new Error("Select a project first.");
      return apiExportImplement(projectId, format);
    },
  });

  const startTrackedChat = useCallback(
    async (
      content: string,
      options?: { stage?: ProjectStageId; editedFromId?: string | null },
    ) => {
      const trimmed = content.trim();
      if (!trimmed || operationRunning) return;

      const activeProjectId = await ensureProject();
      const activeProject =
        project?.id === activeProjectId ? project : await apiFetchProject(activeProjectId);
      const requestedStage =
        options?.stage ??
        (activeProject && isStageId(activeProject.currentStage) ? activeProject.currentStage : undefined);
      const targetStage = requestedStage && isStageId(requestedStage) ? requestedStage : "vision";
      const pendingMessage = createLocalMessage("user", trimmed, {
        editedFromId: options?.editedFromId,
      });

      setLocalMessages((prev) => [...prev, pendingMessage]);
      setActivePromptMessageId(pendingMessage.id);
      setActivityLabel(
        activeProject?.currentStage === "idea"
          ? "Generating vision from your idea"
          : `Refining ${STAGE_LABELS[targetStage]} via chat`,
      );
      setActiveStageAction(targetStage);
      setComposerValue("");

      const operation = await apiStartChatOperation(
        activeProjectId,
        trimmed,
        requestedStage,
        options?.editedFromId,
      );
      setActiveOperationId(operation.id);
    },
    [ensureProject, operationRunning, project],
  );

  const sendMessage = useCallback(
    (content: string, options?: { stage?: ProjectStageId; editedFromId?: string | null }) => {
      void startTrackedChat(content, options);
    },
    [startTrackedChat],
  );

  const generateStage = useCallback(
    async (stage: StageId) => {
      if (!projectId || operationRunning) return;
      const stageIndex = STAGE_ORDER.indexOf(stage);
      const blockingStages = STAGE_ORDER.slice(0, stageIndex).filter(
        (candidate) => project && mapBackendStatus(getStageStatus(project, candidate)) !== "approved",
      );
      if (blockingStages.length > 0) {
        const confirmed = window.confirm(
          `You are generating ${STAGE_LABELS[stage]} before approving ${blockingStages
            .map((candidate) => STAGE_LABELS[candidate])
            .join(", ")}. Continue anyway?`,
        );
        if (!confirmed) return;
      }
      setActivityLabel(`Generating ${STAGE_LABELS[stage]}`);
      setActiveStageAction(stage);
      const operation = await apiStartGenerateOperation(projectId, stage);
      setActiveOperationId(operation.id);
    },
    [operationRunning, project, projectId],
  );

  const generateImplement = useCallback(async () => {
    if (!projectId || operationRunning) return;
    setActivityLabel("Building implementation prompt");
    const operation = await apiStartImplementOperation(projectId);
    setActiveOperationId(operation.id);
  }, [operationRunning, projectId]);

  const cancelActiveOperation = useCallback(async () => {
    if (!activeOperationId) return;
    const cancelled = await apiCancelOperation(activeOperationId);
    queryClient.setQueryData(["operation", activeOperationId], cancelled);
    setActivityLabel(cancelled.statusMessage);
  }, [activeOperationId, queryClient]);

  const fixIssue = useCallback(
    (stage: StageId, issue: ReviewIssue) => {
      const prompt = `Please fix this ${STAGE_LABELS[stage]} issue: ${issue.message}`;
      void startTrackedChat(prompt, { stage });
    },
    [startTrackedChat],
  );

  const startEditingMessage = useCallback((message: Message) => {
    setEditingMessage(message);
    setComposerValue(message.content);
  }, []);

  const cancelEditingMessage = useCallback(() => {
    setEditingMessage(null);
    setComposerValue("");
  }, []);

  const handleComposerSend = useCallback(
    (content: string) => {
      void startTrackedChat(content, {
        editedFromId: editingMessage?.id ?? null,
      });
    },
    [editingMessage?.id, startTrackedChat],
  );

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
        : STAGE_ORDER.map((id) => ({
            id,
            label: STAGE_LABELS[id],
            status: "pending" as const,
            issueCount: 0,
            issueSeverity: undefined,
          })),
    [project],
  );

  const selectedProjectSummary = useMemo(
    () => projectSummaries.find((summary) => summary.id === projectId) ?? null,
    [projectId, projectSummaries],
  );

  const isSending = operationRunning && activeOperation?.type === "chat";
  const isGenerating =
    operationRunning && activeOperation?.type !== "chat"
      ? true
      : approveStageMutation.isPending || manualEditMutation.isPending;

  return {
    project,
    projectId,
    projectSummaries,
    selectedProjectSummary,
    isProjectListLoading: projectListQuery.isLoading,
    isLoading: isLoading && !!projectId,
    isError,
    isGenerating,
    isSending,
    isUploading: uploadMutation.isPending,
    isCreatingProject: createNewProjectMutation.isPending,
    isSavingStage: manualEditMutation.isPending,
    activityLabel: activeOperation?.statusMessage || activityLabel,
    activeStageAction,
    lastChatOperation,
    activeOperation,
    activePromptMessageId,
    messages,
    attachments: project?.attachments ?? [],
    stages,
    currentStage,
    composerValue,
    editingMessage,
    selectedProjectStageLabel: project ? formatProjectStage(project.currentStage) : "Idea",
    goHome: () => syncProjectSelection(null),
    selectProject: (nextProjectId: string) => syncProjectSelection(nextProjectId),
    createNewProject: () => createNewProjectMutation.mutate(),
    setComposerValue,
    cancelEditingMessage,
    startEditingMessage,
    sendMessage: handleComposerSend,
    sendFix: fixIssue,
    stopActiveOperation: cancelActiveOperation,
    uploadFiles: (files: File[]) => uploadMutation.mutate(files),
    generateStage: (stage: StageId) => void generateStage(stage),
    approveStage: (stage: StageId) => approveStageMutation.mutate(stage),
    saveStageData: (stage: StageId, data: EditableStageData) =>
      manualEditMutation.mutateAsync({ stage, data }),
    generateImplement: () => void generateImplement(),
    exportImplement: (format: "markdown" | "json") => exportMutation.mutateAsync(format),
  };
}
