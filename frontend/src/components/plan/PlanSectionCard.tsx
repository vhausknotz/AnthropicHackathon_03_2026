import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { StatusBadge } from "../common/StatusBadge";
import type { StageStatus } from "../../types/project";

interface PlanSectionCardProps {
  title: string;
  status: StageStatus;
  children?: React.ReactNode;
}

export function PlanSectionCard({
  title,
  status,
  children
}: PlanSectionCardProps) {
  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        <StatusBadge status={status} />
      </CardHeader>
      <CardContent>
        <div className="whitespace-pre-line text-xs text-slate-700">
          {children}
        </div>
      </CardContent>
    </Card>
  );
}

