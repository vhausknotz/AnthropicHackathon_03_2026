import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import type { StageId, StageMeta } from "../../types/project";

interface ProgressRailProps {
  stages: StageMeta[];
  currentStage: StageId | null;
  onStageClick?: (stage: StageId) => void;
}

export function ProgressRail({
  stages,
  currentStage,
  onStageClick
}: ProgressRailProps) {
  return (
    <div className="flex h-full flex-1 flex-col justify-between">
      <div className="relative flex flex-col gap-4">
        <div className="absolute left-3 top-1 bottom-10 w-px bg-slate-200" />
        {stages.map((stage) => {
          const isActive = stage.id === currentStage;
          const isCompleted = stage.status === "approved";

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onStageClick?.(stage.id)}
              className={cn(
                "relative flex items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors",
                isActive
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <span
                className={cn(
                  "relative flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 bg-white",
                  isCompleted && "bg-emerald-500 border-emerald-500",
                  isActive && "h-5 w-5 border-indigo-500"
                )}
              >
                {isCompleted && (
                  <span className="h-2 w-2 rounded-full bg-white" />
                )}
              </span>
              <span className="text-xs font-medium tracking-wide">
                {stage.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 pt-4">
        <Button
          className="w-full text-xs font-semibold uppercase tracking-wide"
          onClick={() => {
            window.alert(
              "Implement prompt export will appear here once the backend integration is in place."
            );
          }}
        >
          Implement
        </Button>
      </div>
    </div>
  );
}

