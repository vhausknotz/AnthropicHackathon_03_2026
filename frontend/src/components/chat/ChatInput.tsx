import { useState } from "react";
import { SendHorizonal } from "lucide-react";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";

interface ChatInputProps {
  isSending: boolean;
  onSend: (content: string) => void;
}

export function ChatInput({ isSending, onSend }: ChatInputProps) {
  const [value, setValue] = useState("");

  const handleSend = () => {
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
        placeholder="Describe your product idea or refine the current stage..."
        rows={3}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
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
              <SendHorizonal className="h-3 w-3" />
              Send
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

