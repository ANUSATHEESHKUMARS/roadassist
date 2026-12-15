import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Bot,
  MessageSquarePlus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ChatInput } from "@/components/user/ai/ChatInput";
import { ChatMessage } from "@/components/user/ai/ChatMessage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Vehicle } from "@/types/user/vehicle";
import type { AssistantChatMessage } from "@/types/user/vehicleAssistant";

const STARTER_PROMPTS = [
  "My engine won't crank and the dashboard lights are dim",
  "I hear a squealing noise when braking",
  "Temperature warning light came on while driving",
  "എന്റെ കാർ സ്റ്റാർട്ട് ആകുന്നില്ല, ബാറ്ററി പ്രശ്നമാണോ?",
];

interface AssistantChatProps {
  selectedVehicle: Vehicle | null;
  messages: AssistantChatMessage[];
  conversationId: string | null;
  isConversationExpired?: boolean;
  inputMessage: string;
  onInputChange: (value: string) => void;
  onSend: (overrideText?: string) => void;
  onRetry: () => void;
  onResetConversation: () => void;
  isSending: boolean;
  requestError: string | null;
  failedPrompt: string | null;
}

export function AssistantChat({
  selectedVehicle,
  messages,
  conversationId,
  isConversationExpired = false,
  inputMessage,
  onInputChange,
  onSend,
  onRetry,
  onResetConversation,
  isSending,
  requestError,
  failedPrompt,
}: AssistantChatProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const findPrecedingUserPrompt = (index: number): string | undefined => {
    for (let i = index - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === "user") {
        return messages[i]?.content;
      }
    }
    return undefined;
  };

  return (
    <Card className="border-border bg-card overflow-hidden">
      <CardHeader className="border-b border-border px-4 py-3.5 flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <CardTitle className="text-sm font-semibold text-foreground">
              RoadAssist AI Troubleshooting Chat
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {selectedVehicle
                ? `${selectedVehicle.brand} ${selectedVehicle.model} (${selectedVehicle.year} · ${selectedVehicle.fuelType})`
                : "Select a vehicle above to begin"}
              {conversationId ? " · Session active (30m timeout)" : ""}
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isSending || (messages.length === 0 && !conversationId)}
          onClick={onResetConversation}
        >
          <MessageSquarePlus className="h-3.5 w-3.5 mr-1.5" />
          New Conversation
        </Button>
      </CardHeader>

      <CardContent className="p-0 flex flex-col">
        <div className="min-h-[340px] max-h-[540px] overflow-y-auto p-4 space-y-4 bg-background/40">
          {messages.length === 0 ? (
            <div className="py-8 text-center max-w-xl mx-auto space-y-4">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-primary">
                <Bot className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">
                  Describe your vehicle symptoms
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Share warning lights, unusual sounds, starting trouble, or fluid smells in English or Malayalam. RoadAssist AI will check safety risks and match active service categories.
                </p>
              </div>

              {selectedVehicle && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {STARTER_PROMPTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={isSending}
                      onClick={() => onSend(sample)}
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-50"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((entry, idx) => (
              <ChatMessage
                key={entry.id}
                message={entry}
                {...(selectedVehicle?.id
                  ? { vehicleId: selectedVehicle.id }
                  : {})}
                {...(entry.role === "assistant" && findPrecedingUserPrompt(idx)
                  ? { relatedUserPrompt: findPrecedingUserPrompt(idx) }
                  : {})}
                onSelectFollowUp={(question) =>
                  onInputChange(
                    inputMessage.trim()
                      ? `${inputMessage.trim()}\nRegarding "${question}": `
                      : `Regarding "${question}": `
                  )
                }
                disableActions={isSending}
              />
            ))
          )}

          {isSending && (
            <div className="flex items-start gap-2.5">
              <span className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/15 text-primary animate-pulse">
                <Bot className="h-4 w-4" />
              </span>
              <div className="rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
                Evaluating safety rules, vehicle context, and active RoadAssist services...
              </div>
            </div>
          )}

          {requestError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2 text-xs text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{requestError}</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {isConversationExpired ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isSending}
                      onClick={onResetConversation}
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5 mr-1.5" />
                      Start New Conversation
                    </Button>
                    {failedPrompt && (
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        disabled={isSending}
                        onClick={onRetry}
                      >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        Ask Again in New Chat
                      </Button>
                    )}
                  </>
                ) : (
                  failedPrompt && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isSending}
                      onClick={onRetry}
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                      Retry
                    </Button>
                  )
                )}

                <Link
                  to={`/user/emergency${
                    selectedVehicle?.id
                      ? `?vehicleId=${encodeURIComponent(selectedVehicle.id)}`
                      : ""
                  }`}
                >
                  <Button type="button" size="sm" variant="destructive">
                    Open Emergency Assistance
                  </Button>
                </Link>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <ChatInput
          value={inputMessage}
          onChange={onInputChange}
          onSubmit={() => onSend()}
          isSending={isSending}
          hasSelectedVehicle={Boolean(selectedVehicle?.id)}
        />
      </CardContent>
    </Card>
  );
}

