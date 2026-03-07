import { ScrollArea } from "../ui/scroll-area";
import { PlanSectionCard } from "../plan/PlanSectionCard";
import { EmptyState } from "../common/EmptyState";
import { deriveStageStatus } from "../../api/project";
import type { PlanArtifacts, StageId } from "../../types/project";

interface PlanPanelProps {
  plan: PlanArtifacts | undefined;
  currentStage: StageId | null;
}

export function PlanPanel({ plan, currentStage }: PlanPanelProps) {
  const statusByStage = deriveStageStatus(currentStage ?? "vision");

  return (
    <div className="flex h-full flex-1 flex-col border-l border-border bg-slate-50/80">
      <header className="flex items-center justify-between border-b border-border px-5 py-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Project plan
          </p>
          <p className="text-sm text-slate-900">
            Live SDLC artifacts
          </p>
        </div>
      </header>

      <ScrollArea className="flex-1 px-4 py-4">
        <div className="flex flex-col gap-3">
          <PlanSectionCard
            title="Vision"
            status={statusByStage.vision}
          >
            {plan?.vision ?? (
              <EmptyState
                title="No vision yet"
                description="Start by describing your idea in the chat to generate an initial vision."
              />
            )}
          </PlanSectionCard>

          <PlanSectionCard
            title="Requirements"
            status={statusByStage.requirements}
          >
            {plan?.requirements ?? (
              <EmptyState
                title="No requirements yet"
                description="Refine the vision and ask the planner to propose functional and non-functional requirements."
              />
            )}
          </PlanSectionCard>

          <PlanSectionCard
            title="Architecture"
            status={statusByStage.architecture}
          >
            {plan?.architecture ?? (
              <EmptyState
                title="No architecture yet"
                description="Once requirements are stable, the planner will propose an architecture and data model."
              />
            )}
          </PlanSectionCard>

          <PlanSectionCard
            title="Backlog"
            status={statusByStage.backlog}
          >
            {plan?.backlog ?? (
              <EmptyState
                title="No backlog yet"
                description="Backlog items appear here as the system translates requirements into implementation tasks."
              />
            )}
          </PlanSectionCard>

          <PlanSectionCard
            title="Tests"
            status={statusByStage.tests}
          >
            {plan?.tests ?? (
              <EmptyState
                title="No tests yet"
                description="Test scenarios will show here once the planner derives checks from the backlog."
              />
            )}
          </PlanSectionCard>
        </div>
      </ScrollArea>
    </div>
  );
}

