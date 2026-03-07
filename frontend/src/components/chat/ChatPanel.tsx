import { ScrollArea } from "../ui/scroll-area";
import type { Message } from "../../types/project";
import { MessageList } from "./MessageList";
import { ChatInput } from "./ChatInput";

interface ChatPanelProps {
  projectName: string;
  messages: Message[];
  isLoading: boolean;
  isSending: boolean;
  activityLabel?: string;
  onSendMessage: (content: string) => void;
  placeholder?: string;
}

export function ChatPanel({
  projectName,
  messages,
  isLoading,
  isSending,
  activityLabel,
  onSendMessage,
  placeholder,
}: ChatPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <header className="shrink-0 flex items-center justify-between border-b border-border px-5 py-3">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            SDLC Planner
          </span>
          <span className="text-sm font-medium text-slate-900">
            {projectName}
          </span>
        </div>
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
          {activityLabel ?? "Ready"}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        <ScrollArea className="min-h-0 flex-1 px-5 py-4" viewportClassName="min-h-0">
          <MessageList messages={messages} isLoading={isLoading} />
        </ScrollArea>

        <div className="shrink-0 border-t border-border bg-background px-5 py-3">
          <ChatInput
            isSending={isSending}
            onSend={onSendMessage}
            placeholder={placeholder}
          />
        </div>
      </div>
    </div>
  );
}
