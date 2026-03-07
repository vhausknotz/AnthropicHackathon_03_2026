import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { StatusBadge } from "../common/StatusBadge";
import { Badge } from "../ui/badge";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import type { ReviewIssue, StageStatus } from "../../types/project";

interface PlanSectionCardProps {
  title: string;
  status: StageStatus;
  reviewIssues?: ReviewIssue[];
  actions?: ReactNode;
  subtitle?: ReactNode;
  isActive?: boolean;
  children?: ReactNode;
  defaultOpen?: boolean;
  onFixIssue?: (issue: ReviewIssue) => void;
}

export function PlanSectionCard({
  title,
  status,
  reviewIssues,
  actions,
  subtitle,
  isActive,
  children,
  defaultOpen = true,
  onFixIssue,
}: PlanSectionCardProps) {
  const errors = reviewIssues?.filter((i) => i.severity === "error") ?? [];
  const warnings = reviewIssues?.filter((i) => i.severity === "warning") ?? [];
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <Card className={cn("w-full", isActive && "ring-2 ring-primary/30")}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 text-left"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
          <div className="min-w-0">
            <CardTitle>{title}</CardTitle>
            {subtitle && (
              <div className="mt-1 text-[11px] text-muted-foreground">{subtitle}</div>
            )}
          </div>
        </button>
        <div className="flex items-center gap-2">
          {subtitle && (
            <span className="sr-only">{typeof subtitle === "string" ? subtitle : "Section subtitle"}</span>
          )}
          {actions}
          <StatusBadge status={status} />
        </div>
      </CardHeader>
      {isOpen ? (
        <CardContent className="space-y-3">
          {errors.length > 0 && (
            <div className="space-y-1">
              {errors.map((issue, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-2 rounded border border-red-300/50 bg-red-500/10 px-2 py-1 text-xs text-red-700 dark:text-red-200"
                >
                  <span>{issue.message}</span>
                  {onFixIssue ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 border-red-300/50 bg-background px-2 text-[10px] text-red-700 hover:bg-red-500/10 dark:text-red-200"
                      onClick={() => onFixIssue(issue)}
                    >
                      Fix
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          {warnings.length > 0 && (
            <div className="space-y-1">
              {warnings.map((issue, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-2 rounded border border-amber-300/50 bg-amber-500/10 px-2 py-1 text-xs text-amber-700 dark:text-amber-200"
                >
                  <span>{issue.message}</span>
                  {onFixIssue ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 border-amber-300/50 bg-background px-2 text-[10px] text-amber-700 hover:bg-amber-500/10 dark:text-amber-200"
                      onClick={() => onFixIssue(issue)}
                    >
                      Fix
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          <div className="text-xs text-foreground">{children}</div>
        </CardContent>
      ) : null}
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
