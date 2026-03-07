import { useProject } from "../../hooks/useProject";
import { ProgressRail } from "./ProgressRail";
import { ChatPanel } from "../chat/ChatPanel";
import { PlanPanel } from "./PlanPanel";

export function AppShell() {
  const {
    project,
    stages,
    currentStage,
    sendMessage,
    setStage,
    isLoading,
    isSending
  } = useProject();

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="flex w-56 flex-col border-r border-border bg-white/80 px-4 py-6">
        <div className="mb-6 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Vision → Implement
        </div>
        <ProgressRail
          stages={stages}
          currentStage={currentStage}
          onStageClick={setStage}
        />
      </aside>

      <main className="flex min-h-screen flex-1 flex-row">
        <section className="flex min-h-screen flex-[1.6] flex-col border-r border-border bg-background">
          <ChatPanel
            projectName={project?.name ?? "Project"}
            messages={project?.messages ?? []}
            isLoading={isLoading}
            isSending={isSending}
            onSendMessage={sendMessage}
          />
        </section>

        <section className="flex min-h-screen w-[360px] flex-col bg-slate-25">
          <PlanPanel
            plan={project?.plan}
            currentStage={currentStage}
          />
        </section>
      </main>
    </div>
  );
}

