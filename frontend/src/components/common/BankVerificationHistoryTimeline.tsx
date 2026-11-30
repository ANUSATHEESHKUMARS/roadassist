import React from "react";
import { ArrowRight, History, ShieldCheck, UserRound } from "lucide-react";
import type { BankVerificationHistoryItem } from "@/types/mechanic/mechanicBank";
import {
    BANK_STATUS_META,
    formatBankDateTime,
} from "@/utils/mechanicBankValidation";

interface BankVerificationHistoryTimelineProps {
    history: BankVerificationHistoryItem[];
    emptyMessage?: string;
}

export const BankVerificationHistoryTimeline: React.FC<
    BankVerificationHistoryTimelineProps
> = ({ history, emptyMessage = "No verification activity recorded yet." }) => {
    if (history.length === 0) {
        return (
            <div className="rounded-xl border border-border bg-secondary/40 p-4 text-xs text-muted-foreground">
                {emptyMessage}
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {history.map((entry, idx) => {
                const nextMeta = BANK_STATUS_META[entry.newStatus];
                const prevLabel = entry.previousStatus
                    ? BANK_STATUS_META[entry.previousStatus].label
                    : "New Submission";
                const isAdminAction = Boolean(entry.adminId);

                return (
                    <div
                        key={`${entry.timestamp}-${entry.newStatus}-${idx}`}
                        className="rounded-xl border border-border bg-secondary/40 p-3.5 text-xs"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                    {isAdminAction ? (
                                        <>
                                            <ShieldCheck className="h-3 w-3 text-primary" />
                                            Admin Review
                                        </>
                                    ) : (
                                        <>
                                            <UserRound className="h-3 w-3 text-muted-foreground" />
                                            Mechanic Action
                                        </>
                                    )}
                                </span>

                                <span className="text-muted-foreground">
                                    {prevLabel}
                                </span>
                                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                                <span
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${nextMeta.badgeClassName}`}
                                >
                                    {nextMeta.label}
                                </span>
                            </div>

                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <History className="h-3 w-3" />
                                {formatBankDateTime(entry.timestamp)}
                            </span>
                        </div>

                        {entry.reason && (
                            <p className="mt-2 rounded-lg border border-border/70 bg-card/60 px-2.5 py-2 text-xs text-foreground">
                                {entry.reason}
                            </p>
                        )}

                        {entry.adminId && (
                            <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                                Reviewed by Admin ID: {entry.adminId}
                            </p>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

