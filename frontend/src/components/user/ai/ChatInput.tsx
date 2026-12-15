import type { FormEvent, KeyboardEvent } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const MAX_MESSAGE_CHARS = 1000;

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  isSending?: boolean;
  hasSelectedVehicle?: boolean;
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  disabled = false,
  isSending = false,
  hasSelectedVehicle = true,
}: ChatInputProps) {
  const trimmedLength = value.trim().length;
  const isOverLimit = value.length > MAX_MESSAGE_CHARS;
  const canSend =
    !disabled &&
    !isSending &&
    hasSelectedVehicle &&
    trimmedLength > 0 &&
    !isOverLimit;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSend) {
      onSubmit();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-border bg-card/90 p-3 sm:p-4 space-y-2"
    >
      <Label htmlFor="ai-vehicle-problem-input" className="sr-only">
        Describe your vehicle problem
      </Label>
      <textarea
        id="ai-vehicle-problem-input"
        rows={3}
        value={value}
        maxLength={MAX_MESSAGE_CHARS + 50}
        disabled={disabled || !hasSelectedVehicle}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          hasSelectedVehicle
            ? "Describe your issue in English or Malayalam (e.g., 'Engine temperature warning is rising', 'ബ്രേക്ക് പിടിക്കുമ്പോൾ ശബ്ദം വരുന്നു')..."
            : "Add or select a vehicle first to describe the issue..."
        }
        className="w-full resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={`text-xs ${
            isOverLimit ? "text-destructive font-medium" : "text-muted-foreground"
          }`}
        >
          {value.length}/{MAX_MESSAGE_CHARS} characters · Press Enter to send (Shift+Enter for new line)
        </p>

        <Button type="submit" size="sm" disabled={!canSend}>
          <Send className="h-3.5 w-3.5 mr-1.5" />
          {isSending ? "Analyzing..." : "Ask AI Assistant"}
        </Button>
      </div>
    </form>
  );
}

