import { Paperclip, SendHorizontal, Square, X } from "lucide-react";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";

interface ChatInputProps {
  isSending: boolean;
  isUploading?: boolean;
  isCancelling?: boolean;
  value: string;
  onChange: (value: string) => void;
  editingLabel?: string | null;
  onCancelEdit?: () => void;
  onStop?: () => void;
  onSend: (content: string) => void;
  onUploadFiles: (files: File[]) => void;
  placeholder?: string;
}

export function ChatInput({
  isSending,
  isUploading,
  isCancelling,
  value,
  onChange,
  editingLabel,
  onCancelEdit,
  onStop,
  onSend,
  onUploadFiles,
  placeholder,
}: ChatInputProps) {
  const handleSend = () => {
    if (isSending) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    onSend(trimmed);
  };

  return (
    <div className="flex flex-col gap-2">
      {editingLabel ? (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
          <span className="truncate">{editingLabel}</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-indigo-700"
            onClick={onCancelEdit}
          >
            <X className="mr-1 h-3 w-3" />
            Cancel edit
          </Button>
        </div>
      ) : null}
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Describe your product idea or refine the current stage..."}
        rows={3}
        disabled={isSending}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !isSending) {
            e.preventDefault();
            handleSend();
          }
        }}
      />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Press Enter to send, Shift+Enter for a new line.</span>
        <div className="flex items-center gap-2">
          {isSending ? (
            <Button
              size="sm"
              variant="outline"
              disabled={isCancelling}
              onClick={onStop}
              className="inline-flex items-center gap-1 border-red-200 text-red-700 hover:bg-red-50"
            >
              <Square className="h-3 w-3" />
              {isCancelling ? "Stopping..." : "Stop"}
            </Button>
          ) : null}
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-input px-3 py-1.5 text-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
            <Paperclip className="h-3 w-3" />
            {isUploading ? "Uploading..." : "Attach"}
            <input
              type="file"
              multiple
              className="hidden"
              disabled={isUploading}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                if (files.length > 0) onUploadFiles(files);
                event.target.value = "";
              }}
            />
          </label>
          <Button
            size="sm"
            disabled={isSending || !value.trim()}
            onClick={handleSend}
            className="inline-flex items-center gap-1"
          >
            <SendHorizontal className="h-3 w-3" />
            {editingLabel ? "Save and rerun" : "Send"}
          </Button>
        </div>
      </div>
    </div>
  );
}
