import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { StatusBadge } from "../common/StatusBadge";
import { Badge } from "../ui/badge";
import { cn } from "../../lib/utils";
import type { ReviewIssue, StageStatus } from "../../types/project";

interface PlanSectionCardProps {
  title: string;
  status: StageStatus;
  reviewIssues?: ReviewIssue[];
  actions?: React.ReactNode;
  subtitle?: React.ReactNode;
  isActive?: boolean;
  children?: React.ReactNode;
}

export function PlanSectionCard({
  title,
  status,
  reviewIssues,
  actions,
  subtitle,
  isActive,
  children,
}: PlanSectionCardProps) {
  const errors = reviewIssues?.filter((i) => i.severity === "error") ?? [];
  const warnings = reviewIssues?.filter((i) => i.severity === "warning") ?? [];

  return (
    <Card className={cn("w-full", isActive && "ring-2 ring-indigo-200")}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {subtitle && (
            <div className="mt-1 text-[11px] text-muted-foreground">{subtitle}</div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <StatusBadge status={status} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {errors.length > 0 && (
          <div className="space-y-1">
            {errors.map((issue, i) => (
              <div
                key={i}
                className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-700"
              >
                {issue.message}
              </div>
            ))}
          </div>
        )}
        {warnings.length > 0 && (
          <div className="space-y-1">
            {warnings.map((issue, i) => (
              <div
                key={i}
                className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-700"
              >
                {issue.message}
              </div>
            ))}
          </div>
        )}
        <div className="text-xs text-slate-700">{children}</div>
      </CardContent>
    </Card>
  );
}

export function TracesToBadges({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {ids.map((id) => (
        <Badge key={id} variant="outline" className="text-[10px] px-1 py-0">
          {id}
        </Badge>
      ))}
    </span>
  );
}
