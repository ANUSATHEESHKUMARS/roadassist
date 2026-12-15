import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  CheckCircle2,
  HelpCircle,
  PhoneCall,
  ShieldAlert,
  User as UserIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ServiceRecommendationCard } from "@/components/user/ai/ServiceRecommendationCard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  AssistantChatMessage,
  AssistantUrgency,
} from "@/types/user/vehicleAssistant";

const URGENCY_STYLES: Record<
  AssistantUrgency,
  { label: string; badgeClass: string }
> = {
  low: {
    label: "Low Urgency",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  medium: {
    label: "Medium Urgency",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  high: {
    label: "High Urgency",
    badgeClass: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  },
  critical: {
    label: "Critical Safety Risk",
    badgeClass: "border-destructive/50 bg-destructive/20 text-destructive",
  },
};

interface ChatMessageProps {
  message: AssistantChatMessage;
  vehicleId?: string;
  relatedUserPrompt?: string;
  onSelectFollowUp?: (question: string) => void;
  disableActions?: boolean;
}

export function ChatMessage({
  message,
  vehicleId,
  relatedUserPrompt,
  onSelectFollowUp,
  disableActions = false,
}: ChatMessageProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-primary/30 bg-primary/15 px-4 py-3 text-sm text-foreground whitespace-pre-wrap">
          {message.content}
        </div>
        <span className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-foreground">
          <UserIcon className="h-4 w-4" />
        </span>
      </div>
    );
  }

  const analysis = message.analysis;
  const urgencyMeta = analysis
    ? URGENCY_STYLES[analysis.urgency]
    : URGENCY_STYLES.low;
  const showCriticalBanner =
    Boolean(analysis?.safetyAlert.isCritical) ||
    analysis?.urgency === "critical";

  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/15 text-primary">
        <Bot className="h-4 w-4" />
      </span>

      <div className="max-w-[92%] flex-1 rounded-2xl rounded-bl-sm border border-border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            RoadAssist AI Guidance
          </span>

          {analysis && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  urgencyMeta.badgeClass
                )}
              >
                <ShieldAlert className="h-3 w-3" />
                {urgencyMeta.label}
              </span>
              {analysis.fallbackUsed && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                  Safety Fallback
                </span>
              )}
            </div>
          )}
        </div>

        {showCriticalBanner && analysis && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/50 bg-destructive/15 p-3.5 space-y-2"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
              <AlertOctagon className="h-4 w-4 shrink-0" />
              <span>Immediate Safety Precaution Required</span>
            </div>

            {analysis.safetyAlert.callPublicEmergency && (
              <p className="flex items-start gap-2 text-xs text-foreground">
                <PhoneCall className="h-3.5 w-3.5 mt-0.5 shrink-0 text-destructive" />
                <span>
                  If there is fire, fuel spill, smoke inside the cabin, or any injury, move away from the vehicle and contact local public emergency services immediately (e.g., 112 / 101 / 100).
                </span>
              </p>
            )}

            <div className="pt-1">
              <Link
                to={`/user/emergency${
                  vehicleId
                    ? `?vehicleId=${encodeURIComponent(vehicleId)}${
                        analysis.safetyAlert.emergencyIssueCategory
                          ? `&issueCategory=${encodeURIComponent(
                              analysis.safetyAlert.emergencyIssueCategory
                            )}`
                          : ""
                      }`
                    : ""
                }`}
              >
                <Button type="button" size="sm" variant="destructive">
                  <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
                  Open Emergency Assistance
                </Button>
              </Link>
            </div>
          </div>
        )}

        <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap">
          {message.content}
        </p>

        {analysis && analysis.safetyAdvice.length > 0 && (
          <div className="rounded-xl border border-border bg-muted/60 p-3 space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldAlert className="h-3.5 w-3.5 text-primary" />
              Safety Guidance
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
              {analysis.safetyAdvice.map((tip, index) => (
                <li key={`${message.id}-safety-${index}`}>{tip}</li>
              ))}
            </ul>
          </div>
        )}

        {analysis && analysis.possibleCauses.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
              Possible Causes (Not a Confirmed Diagnosis)
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
              {analysis.possibleCauses.map((cause, index) => (
                <li key={`${message.id}-cause-${index}`}>{cause}</li>
              ))}
            </ul>
          </div>
        )}

        {analysis && analysis.followUpQuestions.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <HelpCircle className="h-3.5 w-3.5 text-primary" />
              Follow-Up Questions
            </p>
            <div className="flex flex-wrap gap-2">
              {analysis.followUpQuestions.map((question, index) => (
                <button
                  key={`${message.id}-q-${index}`}
                  type="button"
                  disabled={disableActions}
                  onClick={() => onSelectFollowUp?.(question)}
                  className="rounded-lg border border-border bg-secondary px-2.5 py-1.5 text-left text-xs text-foreground transition hover:border-primary/50 hover:bg-primary/10 disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        )}

        {analysis && analysis.recommendations.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-foreground">
              Matching RoadAssist Services
            </p>
            <div className="grid gap-2.5">
              {analysis.recommendations.map((rec, index) => (
                <ServiceRecommendationCard
                  key={`${message.id}-rec-${rec.categoryId}-${rec.subcategoryId ?? index}`}
                  recommendation={rec}
                  {...(vehicleId ? { vehicleId } : {})}
                  {...(relatedUserPrompt
                    ? { userProblemSummary: relatedUserPrompt }
                    : {})}
                />
              ))}
            </div>
          </div>
        )}

        {analysis && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
            <span>{analysis.disclaimer}</span>
            {!analysis.conversationSaved && (
              <span className="text-amber-300">
                History not saved temporarily
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

