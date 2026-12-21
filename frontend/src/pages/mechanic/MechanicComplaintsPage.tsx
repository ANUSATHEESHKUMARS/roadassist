import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Eye,
    FileUp,
    Loader2,
    RefreshCw,
    ShieldAlert,
    Trash2,
    X,
} from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import { ComplaintEvidenceGallery } from "@/components/complaint/ComplaintEvidenceGallery";
import { MechanicDisciplinaryBanner } from "@/components/mechanic/MechanicDisciplinaryBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { complaintService } from "@/services/complaint/complaintService";
import { socket } from "@/services/socket/socket";
import {
    COMPLAINT_CATEGORY_LABELS,
    COMPLAINT_STATUS_META,
    DISCIPLINARY_ACTION_LABELS,
    OPERATIONAL_STATUS_META,
    type ComplaintPagination,
    type ComplaintStatus,
    type MechanicComplaintDetail,
    type MechanicComplaintSummary,
    type MechanicDisciplinaryStatus,
} from "@/types/complaint";

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function formatDate(iso?: string): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(d);
}

export default function MechanicComplaintsPage() {
    const { showToast } = useToast();

    const [disciplinaryStatus, setDisciplinaryStatus] =
        useState<MechanicDisciplinaryStatus | null>(null);
    const [items, setItems] = useState<MechanicComplaintSummary[]>([]);
    const [pagination, setPagination] = useState<ComplaintPagination>({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
    });
    const [statusFilter, setStatusFilter] = useState<ComplaintStatus | "all">(
        "all"
    );
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [selectedDetail, setSelectedDetail] =
        useState<MechanicComplaintDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const [responseText, setResponseText] = useState("");
    const [responseFiles, setResponseFiles] = useState<File[]>([]);
    const [submitting, setSubmitting] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [statusRes, listRes] = await Promise.all([
                complaintService.getMechanicDisciplinaryStatus(),
                complaintService.getMechanicComplaints({
                    status: statusFilter,
                    page,
                    limit: 10,
                }),
            ]);
            setDisciplinaryStatus(statusRes);
            setItems(listRes.items);
            setPagination(listRes.pagination);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [page, statusFilter]);

    useEffect(() => {
        let active = true;
        void Promise.resolve().then(() => {
            if (active) {
                void loadAll();
            }
        });
        return () => {
            active = false;
        };
    }, [loadAll]);

    useEffect(() => {
        const handleUpdate = () => {
            void loadAll();
            if (selectedDetail?.id) {
                void complaintService
                    .getMechanicComplaintDetails(selectedDetail.id)
                    .then((fresh) => setSelectedDetail(fresh))
                    .catch(() => undefined);
            }
        };
        socket.on("mechanic_complaint_updated", handleUpdate);
        return () => {
            socket.off("mechanic_complaint_updated", handleUpdate);
        };
    }, [loadAll, selectedDetail?.id]);

    const handleOpenDetail = async (id: string) => {
        setDetailLoading(true);
        try {
            const detail =
                await complaintService.getMechanicComplaintDetails(id);
            setSelectedDetail(detail);
            setResponseText(detail.mechanicResponse ?? "");
            setResponseFiles([]);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setDetailLoading(false);
        }
    };

    const handleSelectFiles = (e: ChangeEvent<HTMLInputElement>) => {
        const incoming = Array.from(e.target.files ?? []);
        e.target.value = "";
        const next = [...responseFiles];
        for (const f of incoming) {
            if (next.length >= MAX_FILES) break;
            if (f.size > 0 && f.size <= MAX_FILE_BYTES) {
                next.push(f);
            }
        }
        setResponseFiles(next);
    };

    const handleSubmitResponse = async (e: FormEvent) => {
        e.preventDefault();
        if (!selectedDetail || submitting) return;
        const trimmed = responseText.trim();
        if (trimmed.length < 5) {
            showToast(
                "Please enter at least 5 characters for your explanation.",
                "error"
            );
            return;
        }

        setSubmitting(true);
        try {
            let evidenceAttachments = undefined;
            if (responseFiles.length > 0) {
                const uploaded = await complaintService.uploadMechanicEvidence(
                    responseFiles
                );
                evidenceAttachments = uploaded.map((u) => ({
                    storageKey: u.storageKey,
                    originalName: u.originalName,
                    mimeType: u.mimeType,
                    sizeBytes: u.sizeBytes,
                }));
            }

            const updated = await complaintService.submitMechanicResponse(
                selectedDetail.id,
                {
                    response: trimmed,
                    ...(evidenceAttachments ? { evidenceAttachments } : {}),
                }
            );
            setSelectedDetail(updated);
            setResponseFiles([]);
            showToast("Response submitted successfully.", "success");
            void loadAll();
        } catch (err) {
            showToast(getApiErrorMessage(err), "error");
        } finally {
            setSubmitting(false);
        }
    };

    const opMeta = disciplinaryStatus
        ? OPERATIONAL_STATUS_META[disciplinaryStatus.effectiveOperationalStatus]
        : null;

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Complaints &amp; Warnings
                    </h1>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Review customer complaints, submit explanations and evidence, and monitor your operational standing.
                    </p>
                </div>

                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void loadAll()}
                    disabled={loading}
                    className="gap-1.5 self-start sm:self-auto"
                >
                    <RefreshCw
                        className={`size-3.5 ${loading ? "animate-spin" : ""}`}
                    />
                    Refresh
                </Button>
            </div>

            <MechanicDisciplinaryBanner status={disciplinaryStatus} />

            {/* Operational Standing Summary Cards */}
            {disciplinaryStatus && opMeta && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <p className="text-[11px] text-muted-foreground">
                                Operational Status
                            </p>
                            <div className="mt-2">
                                <span
                                    className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${opMeta.badgeClass}`}
                                >
                                    {opMeta.label}
                                </span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <p className="text-[11px] text-muted-foreground">
                                Verified Violations
                            </p>
                            <p className="mt-1 text-2xl font-bold text-foreground">
                                {disciplinaryStatus.violationCount}
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-border bg-card">
                        <CardContent className="p-4">
                            <p className="text-[11px] text-muted-foreground">
                                Warning / Policy Threshold
                            </p>
                            <p className="mt-1 text-sm font-semibold text-foreground">
                                {disciplinaryStatus.violationCount === 0
                                    ? "Good Standing (0 violations)"
                                    : disciplinaryStatus.violationCount === 1
                                      ? "First Warning Issued"
                                      : disciplinaryStatus.violationCount === 2
                                        ? "Final Warning Issued"
                                        : disciplinaryStatus.violationCount ===
                                            3
                                          ? disciplinaryStatus.effectiveOperationalStatus ===
                                            "active"
                                              ? "3 Violations (Suspension Expired)"
                                              : "30-Day Suspension Active"
                                          : "Permanent Ban Applied"}
                            </p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Status Filter */}
            <Card className="border-border bg-card">
                <CardContent className="flex items-center justify-between gap-3 p-4">
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(
                                e.target.value as ComplaintStatus | "all"
                            );
                            setPage(1);
                        }}
                        aria-label="Filter mechanic complaints by status"
                        className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                    >
                        <option value="all">All Complaints</option>
                        <option value="awaiting_mechanic_response">
                            Awaiting Your Response
                        </option>
                        <option value="pending">Pending Review</option>
                        <option value="under_review">Under Review</option>
                        <option value="substantiated">Substantiated</option>
                        <option value="dismissed">Dismissed</option>
                    </select>
                </CardContent>
            </Card>

            {error && (
                <Card className="border-destructive/30 bg-destructive/10">
                    <CardContent className="flex items-center gap-2 p-4 text-xs text-destructive">
                        <AlertTriangle className="size-4 shrink-0" />
                        <span>{error}</span>
                    </CardContent>
                </Card>
            )}

            {loading ? (
                <Card className="border-border bg-card">
                    <CardContent className="flex items-center justify-center gap-2 p-10 text-xs text-muted-foreground">
                        <Loader2 className="size-4 animate-spin text-primary" />
                        Loading complaints…
                    </CardContent>
                </Card>
            ) : items.length === 0 ? (
                <Card className="border-border bg-card">
                    <CardContent className="flex flex-col items-center justify-center gap-2 p-10 text-center">
                        <ShieldAlert className="size-8 text-muted-foreground" />
                        <p className="text-sm font-semibold text-foreground">
                            No complaints recorded
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {items.map((item) => {
                        const meta = COMPLAINT_STATUS_META[item.status];
                        return (
                            <Card
                                key={item.id}
                                className="border-border bg-card"
                            >
                                <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-xs font-semibold text-foreground">
                                                {item.complaintRef}
                                            </span>
                                            <span
                                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                            >
                                                {meta.label}
                                            </span>
                                            <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] capitalize text-muted-foreground">
                                                {item.serviceType}
                                            </span>
                                        </div>
                                        <p className="text-xs font-medium text-foreground">
                                            {
                                                COMPLAINT_CATEGORY_LABELS[
                                                    item.category
                                                ]
                                            }
                                        </p>
                                        <p className="line-clamp-2 text-xs text-muted-foreground">
                                            {item.description}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Submitted {formatDate(item.createdAt)}
                                            {item.disciplinaryAction
                                                ? ` · Action: ${DISCIPLINARY_ACTION_LABELS[item.disciplinaryAction]}`
                                                : ""}
                                        </p>
                                    </div>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            void handleOpenDetail(item.id)
                                        }
                                        disabled={detailLoading}
                                        className="gap-1.5 self-start sm:self-center"
                                    >
                                        <Eye className="size-3.5" />
                                        {item.status ===
                                            "awaiting_mechanic_response" &&
                                        !item.hasResponded
                                            ? "Respond"
                                            : "View Details"}
                                    </Button>
                                </CardContent>
                            </Card>
                        );
                    })}

                    {pagination.totalPages > 1 && (
                        <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                            <span>
                                Page {pagination.page} of{" "}
                                {pagination.totalPages} ({pagination.total}{" "}
                                total)
                            </span>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1}
                                    onClick={() => setPage((p) => p - 1)}
                                >
                                    <ChevronLeft className="size-3.5" />
                                    Prev
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page >= pagination.totalPages}
                                    onClick={() => setPage((p) => p + 1)}
                                >
                                    Next
                                    <ChevronRight className="size-3.5" />
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Mechanic Detail & Response Modal */}
            {selectedDetail && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
                    role="dialog"
                    aria-modal="true"
                >
                    <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card shadow-2xl">
                        <div className="flex items-center justify-between border-b border-border px-5 py-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="font-mono text-sm font-bold text-foreground">
                                        {selectedDetail.complaintRef}
                                    </h2>
                                    <span
                                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${COMPLAINT_STATUS_META[selectedDetail.status].badgeClass}`}
                                    >
                                        {
                                            COMPLAINT_STATUS_META[
                                                selectedDetail.status
                                            ].label
                                        }
                                    </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    {
                                        COMPLAINT_CATEGORY_LABELS[
                                            selectedDetail.category
                                        ]
                                    }{" "}
                                    · Service{" "}
                                    <span className="font-mono">
                                        {selectedDetail.originalServiceId}
                                    </span>
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedDetail(null)}
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                aria-label="Close mechanic complaint detail"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        <div className="space-y-4 p-5 text-xs">
                            {selectedDetail.responseRequestNote && (
                                <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-3 text-purple-300">
                                    <p className="font-semibold">
                                        Admin Request for Explanation
                                    </p>
                                    <p className="mt-1">
                                        {selectedDetail.responseRequestNote}
                                    </p>
                                </div>
                            )}

                            <div>
                                <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                                    Complaint Summary
                                </p>
                                <p className="whitespace-pre-line rounded-lg border border-border bg-muted/20 p-3 text-foreground">
                                    {selectedDetail.description}
                                </p>
                            </div>

                            <div>
                                <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                                    Submitted Complaint Evidence
                                </p>
                                <ComplaintEvidenceGallery
                                    attachments={
                                        selectedDetail.evidenceAttachments
                                    }
                                    emptyText="No customer evidence provided."
                                />
                            </div>

                            {selectedDetail.canRespond ? (
                                <form
                                    onSubmit={handleSubmitResponse}
                                    className="space-y-3 rounded-lg border border-border bg-muted/20 p-4"
                                >
                                    <label
                                        htmlFor="mechanic-explanation"
                                        className="block font-semibold text-foreground"
                                    >
                                        Your Explanation &amp; Supporting Evidence
                                    </label>
                                    <textarea
                                        id="mechanic-explanation"
                                        rows={4}
                                        value={responseText}
                                        onChange={(e) =>
                                            setResponseText(e.target.value)
                                        }
                                        disabled={submitting}
                                        placeholder="Provide your explanation, context, or proof regarding this service..."
                                        className="w-full rounded-lg border border-border bg-input p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                        maxLength={2000}
                                    />

                                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background/40 px-4 py-2.5 text-xs font-medium text-foreground hover:border-primary/50">
                                        <FileUp className="size-4 text-primary" />
                                        <span>
                                            Attach Supporting Evidence (Optional, max 5 files)
                                        </span>
                                        <input
                                            type="file"
                                            multiple
                                            accept="image/jpeg,image/png,image/webp,application/pdf"
                                            onChange={handleSelectFiles}
                                            disabled={submitting}
                                            className="hidden"
                                        />
                                    </label>

                                    {responseFiles.length > 0 && (
                                        <div className="space-y-1">
                                            {responseFiles.map((f, idx) => (
                                                <div
                                                    key={`${f.name}-${idx}`}
                                                    className="flex items-center justify-between rounded border border-border bg-background/40 px-3 py-1"
                                                >
                                                    <span className="truncate">
                                                        {f.name}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setResponseFiles(
                                                                (prev) =>
                                                                    prev.filter(
                                                                        (
                                                                            _,
                                                                            i
                                                                        ) =>
                                                                            i !==
                                                                            idx
                                                                    )
                                                            )
                                                        }
                                                        aria-label={`Remove ${f.name}`}
                                                    >
                                                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="flex justify-end gap-2">
                                        <Button
                                            type="submit"
                                            size="sm"
                                            disabled={submitting}
                                        >
                                            {submitting
                                                ? "Submitting Response…"
                                                : "Submit Response"}
                                        </Button>
                                    </div>
                                </form>
                            ) : (
                                selectedDetail.mechanicResponse && (
                                    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-4">
                                        <p className="font-semibold text-foreground">
                                            Your Submitted Response
                                        </p>
                                        <p className="whitespace-pre-line text-foreground">
                                            {selectedDetail.mechanicResponse}
                                        </p>
                                        <ComplaintEvidenceGallery
                                            attachments={
                                                selectedDetail.mechanicResponseEvidence
                                            }
                                            emptyText="No response files attached."
                                        />
                                    </div>
                                )
                            )}

                            {selectedDetail.investigationDecisionReason && (
                                <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-4">
                                    <p className="font-semibold text-foreground">
                                        Admin Decision Outcome
                                    </p>
                                    {selectedDetail.disciplinaryAction && (
                                        <p className="font-semibold text-primary">
                                            {
                                                DISCIPLINARY_ACTION_LABELS[
                                                    selectedDetail
                                                        .disciplinaryAction
                                                ]
                                            }{" "}
                                            (Violation #
                                            {selectedDetail.violationNumber})
                                        </p>
                                    )}
                                    <p className="text-muted-foreground">
                                        {
                                            selectedDetail.investigationDecisionReason
                                        }
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
