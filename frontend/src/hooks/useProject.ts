import {
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import {
  fetchProject,
  sendMessage,
  setStage,
  deriveStageStatus
} from "../api/project";
import {
  STAGE_LABELS,
  STAGE_ORDER,
  type ProjectState,
  type StageId,
  type StageMeta
} from "../types/project";

const PROJECT_QUERY_KEY = ["project", "demo-project"];

export function useProject() {
  const queryClient = useQueryClient();

  const {
    data: project,
    isLoading,
    isError
  } = useQuery<ProjectState>({
    queryKey: PROJECT_QUERY_KEY,
    queryFn: () => fetchProject()
  });

  const sendMessageMutation = useMutation({
    mutationFn: (content: string) => sendMessage({ content }),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROJECT_QUERY_KEY, updated);
    }
  });

  const setStageMutation = useMutation({
    mutationFn: (stage: StageId) => setStage(stage),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROJECT_QUERY_KEY, updated);
    }
  });

  const currentStage: StageId | null = project ? project.currentStage : null;
  const currentStageIndex = currentStage
    ? STAGE_ORDER.indexOf(currentStage)
    : 0;

  const stages: StageMeta[] =
    project && currentStage
      ? STAGE_ORDER.map((id) => {
          const statusByStage = deriveStageStatus(currentStage);
          return {
            id,
            label: STAGE_LABELS[id],
            status: statusByStage[id]
          };
        })
      : STAGE_ORDER.map((id, index) => ({
          id,
          label: STAGE_LABELS[id],
          status: index === 0 ? "in_progress" : "pending"
        }));

  const handleSendMessage = (content: string) => {
    if (!content.trim()) return;
    sendMessageMutation.mutate(content);
  };

  const handleSetStage = (stage: StageId) => {
    setStageMutation.mutate(stage);
  };

  return {
    project,
    isLoading,
    isError,
    stages,
    currentStage,
    currentStageIndex,
    sendMessage: handleSendMessage,
    setStage: handleSetStage,
    isSending: sendMessageMutation.isPending,
    isChangingStage: setStageMutation.isPending
  };
}

