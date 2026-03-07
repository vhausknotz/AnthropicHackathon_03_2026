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
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <div className="mt-1 flex h-6 w-6 items-center flex-shrink-0 justify-center rounded-full bg-primary text-primary-foreground">
            <Bot className="h-3 w-3" />
          </div>
          <div className="flex flex-col min-w-0 flex-1 items-start">
            <span className="mb-0.5 text-[11px] font-semibold text-muted-foreground ml-1">
              Cherry
            </span>
            <div className="max-w-xl rounded-lg border border-border bg-background text-foreground px-3 py-2 text-sm shadow-sm">
              <p className="whitespace-pre-line">
                Hi! I'm Cherry, your SDLC planning AI. 
                <br/><br/>
                Please describe the product or feature you want to build. You can also upload any supporting documents.
              </p>
            </div>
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
            className={`flex items-start gap-2 ${isUser ? 'flex-row-reverse' : ''}`}
          >
            <div className="mt-1 flex h-6 w-6 items-center flex-shrink-0 justify-center rounded-full bg-primary text-primary-foreground">
              <Icon className="h-3 w-3" />
            </div>
            <div className={`flex flex-col min-w-0 flex-1 ${isUser ? 'items-end' : 'items-start'}`}>
              <span className={`mb-0.5 text-[11px] font-semibold text-muted-foreground ${isUser ? 'mr-1' : 'ml-1'}`}>
                {isUser ? "You" : "Cherry"}
              </span>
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
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

