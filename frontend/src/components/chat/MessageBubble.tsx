import { cn } from "../../lib/utils";
import type { MessageRole } from "../../types/project";

interface MessageBubbleProps {
  role: MessageRole;
  content: string;
}

export function MessageBubble({ role, content }: MessageBubbleProps) {
  const isUser = role === "user";
  const isSystem = role === "system";

  return (
    <div
      className={cn(
        "max-w-xl rounded-lg border px-3 py-2 text-sm shadow-sm",
        isUser && "ml-auto bg-slate-900 text-white border-slate-900",
        !isUser &&
          "bg-white text-slate-900 border-slate-200",
        isSystem && "border-dashed text-xs text-muted-foreground"
      )}
    >
      <p className="whitespace-pre-line">{content}</p>
    </div>
  );
}

