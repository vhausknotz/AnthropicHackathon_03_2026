import { FileText } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description?: string;
}

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-2 text-xs text-muted-foreground">
      <FileText className="h-4 w-4" />
      <div className="space-y-1">
        <p className="font-medium text-slate-900">{title}</p>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}

