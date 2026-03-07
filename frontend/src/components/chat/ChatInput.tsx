import { useState } from "react";
import { SendHorizontal } from "lucide-react";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";

interface ChatInputProps {
  isSending: boolean;
  onSend: (content: string) => void;
  placeholder?: string;
}

export function ChatInput({ isSending, onSend, placeholder }: ChatInputProps) {
  const [value, setValue] = useState("");

  const handleSend = () => {
    if (isSending) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setValue("");
  };

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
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
        <Button
          size="sm"
          disabled={isSending}
          onClick={handleSend}
          className="inline-flex items-center gap-1"
        >
          {isSending ? (
            "Sending..."
          ) : (
            <>
              <SendHorizontal className="h-3 w-3" />
              Send
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
