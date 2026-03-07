import { useState, useEffect } from "react";
import { ScrollArea } from "../ui/scroll-area";
import type { Message, OperationRecord, ProjectAttachment } from "../../types/project";
import { MessageList } from "./MessageList";
import { ChatInput } from "./ChatInput";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { Paperclip, Square, X } from "lucide-react";
import { Button } from "../ui/button";

interface ChatPanelProps {
  projectName: string;
  messages: Message[];
  attachments: ProjectAttachment[];
  isLoading: boolean;
  isSending: boolean;
  isProcessing?: boolean;
  isUploading?: boolean;
  activityLabel?: string;
  activeOperation?: OperationRecord | null;
  activePromptMessageId?: string | null;
  composerValue: string;
  editingMessage?: Message | null;
  onComposerChange: (value: string) => void;
  onCancelEdit: () => void;
  onEditMessage: (message: Message) => void;
  onCopyMessage: (message: Message) => void;
  onAnswerQuestion: (answer: string) => void;
  onStopOperation: () => void;
  onSendMessage: (content: string) => void;
  onUploadFiles: (files: File[]) => void;
  onRemoveAttachment: (attachmentId: string) => void;
  onRenameProject: (name: string) => void;
  placeholder?: string;
}

export function ChatPanel({
  projectName,
  messages,
  attachments,
  isLoading,
  isSending,
  isProcessing,
  isUploading,
  activityLabel,
  activeOperation,
  activePromptMessageId,
  composerValue,
  editingMessage,
  onComposerChange,
  onCancelEdit,
  onEditMessage,
  onCopyMessage,
  onAnswerQuestion,
  onStopOperation,
  onSendMessage,
  onUploadFiles,
  onRemoveAttachment,
  onRenameProject,
  placeholder,
}: ChatPanelProps) {
  const isCancelling = activeOperation?.status === "cancel_requested";
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState(projectName);

  useEffect(() => {
    setEditNameValue(projectName);
  }, [projectName]);

  const handleRenameSubmit = () => {
    if (editNameValue.trim() && editNameValue !== projectName) {
      onRenameProject(editNameValue.trim());
    }
    setIsEditingName(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <header className="shrink-0 flex items-center justify-between border-b border-border px-5 py-3">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Cherry
          </span>
          {isEditingName ? (
            <input
              autoFocus
              className="h-6 w-48 rounded-sm border border-primary/30 bg-background px-1.5 text-sm font-medium text-foreground outline-none focus:border-primary"
              value={editNameValue}
              onChange={(e) => setEditNameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRenameSubmit();
                if (e.key === "Escape") {
                  setEditNameValue(projectName);
                  setIsEditingName(false);
                }
              }}
              onBlur={handleRenameSubmit}
            />
          ) : (
            <span
              className="cursor-pointer text-sm font-medium text-foreground hover:underline decoration-muted-foreground/50 underline-offset-4"
              onClick={() => setIsEditingName(true)}
              title="Click to rename project"
            >
              {projectName}
            </span>
          )}
        </div>
        {isSending || isProcessing ? (
          <LoadingSpinner label={activityLabel ?? "Working"} compact />
        ) : (
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            {activityLabel ?? "Ready"}
          </span>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        {activeOperation && (activeOperation.status === "running" || activeOperation.status === "cancel_requested") ? (
          <div className="shrink-0 border-b border-primary/15 bg-primary/10 px-5 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                  Current activity
                </div>
                <div className="truncate text-sm font-medium text-foreground">
                  {activeOperation.statusMessage || activityLabel || "Working"}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="border-red-200 text-red-700 hover:bg-red-50"
                disabled={isCancelling}
                onClick={onStopOperation}
              >
                <Square className="mr-1 h-3 w-3 fill-current" />
                {isCancelling ? "Stopping..." : "Stop"}
              </Button>
            </div>
          </div>
        ) : null}

        {(attachments.length > 0 || isUploading) && (
          <div className="shrink-0 border-b border-border bg-muted/30 px-5 py-2">
            <div className="flex flex-wrap items-center gap-2">
              {attachments.map((attachment) => (
                <span
                  key={attachment.id}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-foreground shadow-sm"
                >
                  <Paperclip className="h-3 w-3" />
                  {attachment.filename}
                  <button
                    type="button"
                    className="rounded-full p-0.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                    onClick={() => onRemoveAttachment(attachment.id)}
                    title={`Remove ${attachment.filename}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {isUploading && <LoadingSpinner label="Uploading files" compact />}
            </div>
          </div>
        )}

        <ScrollArea className="min-h-0 flex-1 px-5 py-4" viewportClassName="min-h-0">
          <MessageList
            messages={messages}
            isLoading={isLoading}
            activePromptMessageId={activePromptMessageId}
            onEditMessage={onEditMessage}
            onCopyMessage={onCopyMessage}
            onAnswerQuestion={onAnswerQuestion}
            onStopMessage={onStopOperation}
          />
        </ScrollArea>

        <div className="shrink-0 border-t border-border bg-background px-5 py-3">
          <ChatInput
            isSending={isSending}
            isUploading={isUploading}
            isCancelling={isCancelling}
            value={composerValue}
            onChange={onComposerChange}
            editingLabel={
              editingMessage ? "Editing an earlier prompt. Sending will append a rerun." : null
            }
            onCancelEdit={onCancelEdit}
            onStop={onStopOperation}
            onSend={onSendMessage}
            onUploadFiles={onUploadFiles}
            placeholder={placeholder}
          />
        </div>
      </div>
    </div>
  );
}
