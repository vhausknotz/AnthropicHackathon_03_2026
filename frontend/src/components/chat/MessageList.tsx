import { useEffect, useRef } from "react";
import { User, Bot } from "lucide-react";
import type { Message } from "../../types/project";
import { MessageBubble } from "./MessageBubble";
import { LoadingSpinner } from "../common/LoadingSpinner";

interface MessageListProps {
  messages: Message[];
  isLoading: boolean;
  activePromptMessageId?: string | null;
  onEditMessage?: (message: Message) => void;
  onCopyMessage?: (message: Message) => void;
  onAnswerQuestion?: (answer: string) => void;
  onStopMessage?: () => void;
}

export function MessageList({
  messages,
  isLoading,
  activePromptMessageId,
  onEditMessage,
  onCopyMessage,
  onAnswerQuestion,
  onStopMessage,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, isLoading]);

  if (isLoading && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        <LoadingSpinner label="Loading project conversation" />
      </div>
    );
  }

  if (!isLoading && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-md rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-6 text-center">
          <div className="text-sm font-medium text-slate-900">Start planning</div>
          <div className="mt-2 text-sm text-slate-500">
            Create or select a project, upload any supporting files, then describe the product
            you want to build.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {messages.map((message) => {
        const isUser = message.role === "user";
        const Icon = isUser ? User : Bot;

        return (
          <div
            key={message.id}
            className="flex items-start gap-2"
          >
            <div className="mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white">
              <Icon className="h-3 w-3" />
            </div>
            <MessageBubble
              role={message.role}
              content={message.content}
              questions={message.questions}
              isPending={message.pending}
              isSuperseded={message.superseded}
              canEdit={message.role === "user"}
              canStop={message.id === activePromptMessageId}
              onEdit={message.role === "user" ? () => onEditMessage?.(message) : undefined}
              onCopy={() => onCopyMessage?.(message)}
              onAnswerQuestion={onAnswerQuestion}
              onStop={message.id === activePromptMessageId ? onStopMessage : undefined}
            />
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

