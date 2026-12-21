import { AlertTriangle, Ban, Clock, ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { MechanicDisciplinaryStatus } from "@/types/complaint";

function formatDateTime(iso?: string): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    }).format(d);
}

function formatRemainingDuration(ms?: number): string {
    if (ms === undefined || !Number.isFinite(ms) || ms <= 0) {
        return "0 hours";
    }
    const totalHours = Math.ceil(ms / (60 * 60 * 1000));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    if (days > 0) {
        return `${days} day${days === 1 ? "" : "s"}${hours > 0 ? ` ${hours} hr${hours === 1 ? "" : "s"}` : ""}`;
    }
    return `${hours} hour${hours === 1 ? "" : "s"}`;
}

interface MechanicDisciplinaryBannerProps {
    status: MechanicDisciplinaryStatus | null;
}

export function MechanicDisciplinaryBanner({
    status,
}: MechanicDisciplinaryBannerProps) {
    if (!status) return null;

    if (status.effectiveOperationalStatus === "banned") {
        return (
            <Card className="border-destructive/40 bg-destructive/10">
                <CardContent className="flex items-start gap-3 p-4 text-xs">
                    <Ban className="mt-0.5 size-5 shrink-0 text-destructive" />
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-destructive">
                            Account Service Access Permanently Banned
                        </p>
                        <p className="text-foreground">
                            Your mechanic service access has been permanently banned following four verified violations.
                        </p>
                        {status.disciplinaryReason && (
                            <p className="text-muted-foreground">
                                Reason: {status.disciplinaryReason}
                            </p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                            Effective from: {formatDateTime(status.bannedAt)} ·
                            Total verified violations: {status.violationCount}.
                            You still retain access to complaint responses, prior service history, earnings, and normal customer features.
                        </p>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (status.effectiveOperationalStatus === "suspended") {
        return (
            <Card className="border-amber-500/40 bg-amber-500/10">
                <CardContent className="flex items-start gap-3 p-4 text-xs">
                    <Clock className="mt-0.5 size-5 shrink-0 text-amber-400" />
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-amber-300">
                            Mechanic Services Suspended (30 Days)
                        </p>
                        <p className="text-foreground">
                            Your mechanic services have been suspended for 30 days following three verified violations.
                        </p>
                        <div className="grid grid-cols-1 gap-1 pt-1 text-[11px] text-muted-foreground sm:grid-cols-3">
                            <span>
                                Start: {formatDateTime(status.suspendedAt)}
                            </span>
                            <span>
                                Ends: {formatDateTime(status.suspendedUntil)}
                            </span>
                            <span className="font-semibold text-amber-300">
                                Remaining:{" "}
                                {formatRemainingDuration(
                                    status.remainingSuspensionMs
                                )}
                            </span>
                        </div>
                        {status.disciplinaryReason && (
                            <p className="text-muted-foreground">
                                Investigation Reason: {status.disciplinaryReason}
                            </p>
                        )}
                        {status.latestViolationRef && (
                            <p className="font-mono text-[11px] text-muted-foreground">
                                Complaint Reference: {status.latestViolationRef}
                            </p>
                        )}
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (status.violationCount === 2) {
        return (
            <Card className="border-amber-500/40 bg-amber-500/10">
                <CardContent className="flex items-start gap-3 p-4 text-xs">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-400" />
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-amber-300">
                            Final Warning Issued (2 Verified Violations)
                        </p>
                        <p className="text-foreground">
                            You have received your final warning. Your next verified violation will result in a 30-day suspension.
                        </p>
                        {status.disciplinaryReason && (
                            <p className="text-muted-foreground">
                                Reason: {status.disciplinaryReason}
                            </p>
                        )}
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (status.violationCount === 1) {
        return (
            <Card className="border-amber-500/30 bg-amber-500/5">
                <CardContent className="flex items-start gap-3 p-4 text-xs">
                    <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-400" />
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-amber-300">
                            First Warning Issued (1 Verified Violation)
                        </p>
                        <p className="text-foreground">
                            You have received your first verified warning. Please follow RoadAssist service standards.
                        </p>
                        {status.disciplinaryReason && (
                            <p className="text-muted-foreground">
                                Reason: {status.disciplinaryReason}
                            </p>
                        )}
                    </div>
                </CardContent>
            </Card>
        );
    }

    return null;
}

