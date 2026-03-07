import { ScrollArea } from "../ui/scroll-area";
import type { Message } from "../../types/project";
import { MessageList } from "./MessageList";
import { ChatInput } from "./ChatInput";

interface ChatPanelProps {
  projectName: string;
  messages: Message[];
  isLoading: boolean;
  isSending: boolean;
  onSendMessage: (content: string) => void;
}

export function ChatPanel({
  projectName,
  messages,
  isLoading,
  isSending,
  onSendMessage
}: ChatPanelProps) {
  return (
    <div className="flex h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-border px-5 py-3">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            SDLC Planner
          </span>
          <span className="text-sm font-medium text-slate-900">
            {projectName}
          </span>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
          Agents ready
        </span>
      </header>

      <div className="flex flex-1 flex-col">
        <ScrollArea className="flex-1 px-5 py-4">
          <MessageList messages={messages} isLoading={isLoading} />
        </ScrollArea>

        <div className="border-t border-border px-5 py-3">
          <ChatInput
            isSending={isSending}
            onSend={onSendMessage}
          />
        </div>
      </div>
    </div>
  );
}

