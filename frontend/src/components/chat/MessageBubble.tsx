import { Copy, Pencil, Square } from "lucide-react";
import { cn } from "../../lib/utils";
import type { MessageRole } from "../../types/project";
import { Button } from "../ui/button";

interface MessageBubbleProps {
  role: MessageRole;
  content: string;
  isSuperseded?: boolean;
  canEdit?: boolean;
  canStop?: boolean;
  onEdit?: () => void;
  onCopy?: () => void;
  onStop?: () => void;
}

export function MessageBubble({
  role,
  content,
  isSuperseded,
  canEdit,
  canStop,
  onEdit,
  onCopy,
  onStop,
}: MessageBubbleProps) {
  const isUser = role === "user";
  const isSystem = role === "system";

  return (
    <div
      className={cn(
        "max-w-xl rounded-lg border px-3 py-2 text-sm shadow-sm",
        isUser && "ml-auto bg-slate-900 text-white border-slate-900",
        !isUser &&
          "bg-white text-slate-900 border-slate-200",
        isSystem && "border-dashed text-xs text-muted-foreground",
        isSuperseded && "opacity-60"
      )}
    >
      <div className="mb-1 flex items-center justify-end gap-1">
        {onCopy ? (
          <Button
            size="icon"
            variant="ghost"
            className={cn("h-6 w-6", isUser ? "text-white hover:bg-white/10" : "")}
            onClick={onCopy}
            title="Copy message"
          >
            <Copy className="h-3 w-3" />
          </Button>
        ) : null}
        {canEdit && onEdit ? (
          <Button
            size="icon"
            variant="ghost"
            className={cn("h-6 w-6", isUser ? "text-white hover:bg-white/10" : "")}
            onClick={onEdit}
            title="Edit and rerun"
          >
            <Pencil className="h-3 w-3" />
          </Button>
        ) : null}
        {canStop && onStop ? (
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "h-6 w-6",
              isUser ? "text-red-100 hover:bg-white/10" : "text-red-700 hover:bg-red-50",
            )}
            onClick={onStop}
            title="Stop operation"
          >
            <Square className="h-3 w-3 fill-current" />
          </Button>
        ) : null}
      </div>
      <p className="whitespace-pre-line">{content}</p>
      {isSuperseded ? (
        <p className={cn("mt-2 text-[10px]", isUser ? "text-slate-300" : "text-slate-500")}>
          Replaced by a later edited prompt.
        </p>
      ) : null}
    </div>
  );
}

