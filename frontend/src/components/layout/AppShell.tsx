import { useProject } from "../../hooks/useProject";
import { ProgressRail } from "./ProgressRail";
import { ChatPanel } from "../chat/ChatPanel";
import { PlanPanel } from "./PlanPanel";

export function AppShell() {
  const {
    project,
    projectId,
    stages,
    currentStage,
    messages,
    sendMessage,
    generateStage,
    approveStage,
    saveStageEdits,
    generateImplement,
    isLoading,
    isSending,
    isGenerating,
    isSaving,
    activityLabel,
    activeStageAction,
  } = useProject();

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50 text-slate-900">
      <aside className="flex min-h-0 w-56 shrink-0 flex-col border-r border-border bg-white/80 px-4 py-6">
        <div className="mb-6 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Vision &rarr; Implement
        </div>
        <ProgressRail
          stages={stages}
          currentStage={currentStage}
          isGenerating={isGenerating}
          activeStageAction={activeStageAction}
          activityLabel={activityLabel}
          hasProject={!!projectId}
          onGenerate={generateStage}
          onApprove={approveStage}
          onImplement={generateImplement}
        />
      </aside>

      <main className="flex min-h-0 flex-1 flex-row overflow-hidden">
        <section className="flex min-h-0 min-w-0 flex-[1.6] flex-col border-r border-border bg-background">
          <ChatPanel
            projectName={project?.name ?? "New Project"}
            messages={messages}
            isLoading={isLoading}
            isSending={isSending || isGenerating}
            activityLabel={activityLabel}
            onSendMessage={sendMessage}
            placeholder={
              !projectId
                ? "Describe your product idea to get started..."
                : undefined
            }
          />
        </section>

        <section className="flex min-h-0 w-[360px] shrink-0 flex-col bg-slate-25">
          <PlanPanel
            project={project}
            currentStage={currentStage}
            onSaveStage={saveStageEdits}
            isSaving={isSaving}
            activeStageAction={activeStageAction}
          />
        </section>
      </main>
    </div>
  );
}
