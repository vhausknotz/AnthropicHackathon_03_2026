import { useState } from "react";
import { Copy, Pencil, SendHorizontal, Square } from "lucide-react";
import { cn } from "../../lib/utils";
import type { ChatQuestion, MessageRole } from "../../types/project";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { LoadingSpinner } from "../common/LoadingSpinner";

interface MessageBubbleProps {
  role: MessageRole;
  content: string;
  questions?: ChatQuestion[];
  isPending?: boolean;
  isSuperseded?: boolean;
  canEdit?: boolean;
  canStop?: boolean;
  onEdit?: () => void;
  onCopy?: () => void;
  onAnswerQuestion?: (answer: string) => void;
  onStop?: () => void;
}

export function MessageBubble({
  role,
  content,
  questions,
  isPending,
  isSuperseded,
  canEdit,
  canStop,
  onEdit,
  onCopy,
  onAnswerQuestion,
  onStop,
}: MessageBubbleProps) {
  const isUser = role === "user";
  const isSystem = role === "system";
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});

  return (
    <div
      className={cn(
        "max-w-xl rounded-lg border px-3 py-2 text-sm shadow-sm",
        isUser && "ml-auto border-primary bg-primary text-primary-foreground",
        !isUser && "border-border bg-background text-foreground",
        isSystem && "border-dashed text-xs text-muted-foreground",
        isSuperseded && "opacity-60"
      )}
    >
      <div className="flex items-center gap-2">
        <div className="flex-1">
          {isPending ? (
            <LoadingSpinner label={content || "Cherry is thinking"} compact />
          ) : (
            <p className="whitespace-pre-line">{content}</p>
          )}
        </div>
        <div className="flex items-center gap-1 self-stretch">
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
      </div>
      {questions && questions.length > 0 ? (
        <div className="mt-3 space-y-3 rounded-xl border border-border bg-muted/40 p-3">
          {questions.map((question) => (
            <div key={question.id} className="space-y-2">
              <div className="text-sm font-medium text-foreground">{question.prompt}</div>
              <div className="flex flex-wrap gap-2">
                {question.options.map((option) => (
                  <Button
                    key={option.id}
                    size="sm"
                    variant="outline"
                    className="h-auto min-h-8 whitespace-normal py-1 text-left"
                    onClick={() => onAnswerQuestion?.(option.label)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              {question.allowCustom ? (
                <div className="space-y-2">
                  <Textarea
                    rows={2}
                    value={customAnswers[question.id] ?? ""}
                    onChange={(event) =>
                      setCustomAnswers((current) => ({
                        ...current,
                        [question.id]: event.target.value,
                      }))
                    }
                    placeholder="Or type a custom answer..."
                    className="min-h-[64px] text-sm"
                  />
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={!customAnswers[question.id]?.trim()}
                      onClick={() => {
                        const answer = customAnswers[question.id]?.trim();
                        if (!answer) return;
                        onAnswerQuestion?.(answer);
                        setCustomAnswers((current) => ({ ...current, [question.id]: "" }));
                      }}
                    >
                      <SendHorizontal className="mr-1 h-3 w-3" />
                      Send answer
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {isSuperseded ? (
        <p className={cn("mt-2 text-[10px]", isUser ? "text-primary-foreground/70" : "text-muted-foreground")}>
          Replaced by a later edited prompt.
        </p>
      ) : null}
    </div>
  );
}

