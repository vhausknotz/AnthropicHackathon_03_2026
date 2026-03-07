import { useEffect, useRef } from "react";
import { Loader2, User, Bot } from "lucide-react";
import type { Message } from "../../types/project";
import { MessageBubble } from "./MessageBubble";

interface MessageListProps {
  messages: Message[];
  isLoading: boolean;
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, isLoading]);

  if (isLoading && messages.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading project conversation...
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
            />
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

