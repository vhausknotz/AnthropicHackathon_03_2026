import { Check, Play, Loader2, AlertTriangle } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import type { OperationRecord, StageId, StageMeta } from "../../types/project";
import { LoadingSpinner } from "../common/LoadingSpinner";

interface ProgressRailProps {
  stages: StageMeta[];
  currentStage: StageId | null;
  isGenerating?: boolean;
  activeStageAction?: StageId | null;
  activityLabel?: string;
  activeOperation?: OperationRecord | null;
  hasProject?: boolean;
  onStageClick?: (stage: StageId) => void;
  onGenerate?: (stage: StageId) => void;
  onApprove?: (stage: StageId) => void;
  onImplement?: () => void;
}

export function ProgressRail({
  stages,
  currentStage,
  isGenerating,
  activeStageAction,
  activityLabel,
  activeOperation,
  hasProject,
  onStageClick,
  onGenerate,
  onApprove,
  onImplement,
}: ProgressRailProps) {
  const allApproved = stages.every((s) => s.status === "approved");

  return (
    <div className="flex min-h-0 h-full flex-1 flex-col justify-between">
      <div className="relative min-h-0 flex flex-col gap-3 overflow-y-auto pr-1">
        {activeOperation && (activeOperation.status === "running" || activeOperation.status === "cancel_requested") ? (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
            <div className="font-semibold uppercase tracking-wide">Working now</div>
            <div className="mt-1 text-sm font-medium text-slate-900">
              {activeOperation.statusMessage || activityLabel}
            </div>
          </div>
        ) : null}
        <div className="absolute left-3 top-1 bottom-10 w-px bg-slate-200" />
        {stages.map((stage) => {
          const isActive = stage.id === currentStage;
          const isCompleted = stage.status === "approved";
          const isInProgress = stage.status === "in_progress";
          const isWorking = activeStageAction === stage.id && !!isGenerating;
          const canGenerate =
            hasProject && !isGenerating && stage.status === "pending";
          const canApprove =
            hasProject && !isGenerating && isInProgress;

          return (
            <div key={stage.id} className="space-y-1">
              <button
                type="button"
                onClick={() => onStageClick?.(stage.id)}
                className={cn(
                  "relative flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors",
                  isActive
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white",
                    isCompleted && "bg-emerald-500 border-emerald-500",
                    isActive && !isCompleted && "h-5 w-5 border-indigo-500",
                  )}
                >
                  {isCompleted && (
                    <Check className="h-2.5 w-2.5 text-white" />
                  )}
                </span>
                <span className="text-xs font-medium tracking-wide">
                  {stage.label}
                </span>
                {stage.issueCount > 0 && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "ml-auto text-[10px] px-1 py-0",
                      stage.issueSeverity === "error" && "border-red-200 text-red-700",
                      stage.issueSeverity === "warning" && "border-amber-200 text-amber-700",
                    )}
                  >
                    {stage.issueCount}
                  </Badge>
                )}
              </button>

              {/* Action buttons */}
              {(canGenerate || canApprove || isWorking) && (
                <div className="flex gap-1.5 pl-8">
                  {canGenerate && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[10px] gap-1"
                      onClick={() => onGenerate?.(stage.id)}
                      disabled={isGenerating}
                    >
                      <Play className="h-2.5 w-2.5" />
                      Generate
                    </Button>
                  )}
                  {canApprove && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[10px] gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                      onClick={() => onApprove?.(stage.id)}
                      disabled={isGenerating}
                    >
                      <Check className="h-2.5 w-2.5" />
                      Approve
                    </Button>
                  )}
                  {isWorking && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      Working
                    </span>
                  )}
                  {!isWorking && stage.issueCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-700">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      Has issues
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isGenerating && (
        <div className="px-2 py-2">
          <LoadingSpinner label={activityLabel ?? "Agents working"} compact />
        </div>
      )}

      <div className="mt-6 pt-4">
        <Button
          className="w-full text-xs font-semibold uppercase tracking-wide"
          disabled={!allApproved || isGenerating || !hasProject}
          onClick={() => onImplement?.()}
        >
          Implement
        </Button>
        {!allApproved && hasProject && (
          <p className="mt-1 text-center text-[10px] text-muted-foreground">
            Approve all stages first
          </p>
        )}
      </div>
    </div>
  );
}
