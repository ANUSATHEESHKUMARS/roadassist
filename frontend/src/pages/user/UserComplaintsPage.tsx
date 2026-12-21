import { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Eye,
    Loader2,
    RefreshCw,
    ShieldAlert,
    X,
} from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import { ComplaintEvidenceGallery } from "@/components/complaint/ComplaintEvidenceGallery";
import { Breadcrumb } from "@/components/layout/user/Breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { complaintService } from "@/services/complaint/complaintService";
import { socket } from "@/services/socket/socket";
import {
    COMPLAINT_CATEGORY_LABELS,
    COMPLAINT_STATUS_META,
    DISCIPLINARY_ACTION_LABELS,
    type ComplaintPagination,
    type ComplaintServiceType,
    type ComplaintStatus,
    type CustomerComplaintDetail,
    type CustomerComplaintSummary,
} from "@/types/complaint";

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

export default function UserComplaintsPage() {
    const [items, setItems] = useState<CustomerComplaintSummary[]>([]);
    const [pagination, setPagination] = useState<ComplaintPagination>({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
    });
    const [statusFilter, setStatusFilter] = useState<ComplaintStatus | "all">(
        "all"
    );
    const [serviceTypeFilter, setServiceTypeFilter] = useState<
        ComplaintServiceType | "all"
    >("all");
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [selectedDetail, setSelectedDetail] =
        useState<CustomerComplaintDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const loadComplaints = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await complaintService.getMyComplaints({
                status: statusFilter,
                serviceType: serviceTypeFilter,
                page,
                limit: 10,
            });
            setItems(res.items);
            setPagination(res.pagination);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [page, serviceTypeFilter, statusFilter]);

    useEffect(() => {
        let active = true;
        void Promise.resolve().then(() => {
            if (active) {
                void loadComplaints();
            }
        });
        return () => {
            active = false;
        };
    }, [loadComplaints]);

    useEffect(() => {
        const handleUpdate = () => {
            void loadComplaints();
            if (selectedDetail?.id) {
                void complaintService
                    .getMyComplaintDetails(selectedDetail.id)
                    .then((fresh) => setSelectedDetail(fresh))
                    .catch(() => undefined);
            }
        };

        socket.on("customer_complaint_updated", handleUpdate);
        return () => {
            socket.off("customer_complaint_updated", handleUpdate);
        };
    }, [loadComplaints, selectedDetail?.id]);

    const handleOpenDetail = async (id: string) => {
        setDetailLoading(true);
        try {
            const detail = await complaintService.getMyComplaintDetails(id);
            setSelectedDetail(detail);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setDetailLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <Breadcrumb
                items={[
                    { label: "Dashboard", href: "/user/dashboard" },
                    { label: "My Complaints" },
                ]}
            />

            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        My Complaints
                    </h1>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Track investigations and admin resolutions for your reported services.
                    </p>
                </div>

                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void loadComplaints()}
                    disabled={loading}
                    className="gap-1.5 self-start sm:self-auto"
                >
                    <RefreshCw
                        className={`size-3.5 ${loading ? "animate-spin" : ""}`}
                    />
                    Refresh
                </Button>
            </div>

            {/* Filters */}
            <Card className="border-border bg-card">
                <CardContent className="flex flex-wrap items-center gap-3 p-4">
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(
                                e.target.value as ComplaintStatus | "all"
                            );
                            setPage(1);
                        }}
                        aria-label="Filter complaints by status"
                        className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                    >
                        <option value="all">All Statuses</option>
                        <option value="pending">Pending Review</option>
                        <option value="under_review">Under Review</option>
                        <option value="awaiting_mechanic_response">
                            Awaiting Mechanic Response
                        </option>
                        <option value="substantiated">Substantiated</option>
                        <option value="dismissed">Dismissed</option>
                    </select>

                    <select
                        value={serviceTypeFilter}
                        onChange={(e) => {
                            setServiceTypeFilter(
                                e.target.value as ComplaintServiceType | "all"
                            );
                            setPage(1);
                        }}
                        aria-label="Filter complaints by service type"
                        className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                    >
                        <option value="all">All Services</option>
                        <option value="emergency">Emergency</option>
                        <option value="scheduled">Scheduled Booking</option>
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
                        Loading your complaints…
                    </CardContent>
                </Card>
            ) : items.length === 0 ? (
                <Card className="border-border bg-card">
                    <CardContent className="flex flex-col items-center justify-center gap-2 p-10 text-center">
                        <ShieldAlert className="size-8 text-muted-foreground" />
                        <p className="text-sm font-semibold text-foreground">
                            No complaints found
                        </p>
                        <p className="max-w-md text-xs text-muted-foreground">
                            If you ever experience fraud, overcharging, incomplete service, or misconduct during an assigned Emergency or Scheduled service, open that service&apos;s details page and select Report a Problem.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {items.map((item) => {
                        const statusMeta = COMPLAINT_STATUS_META[item.status];
                        return (
                            <Card
                                key={item.id}
                                className="border-border bg-card transition-colors hover:border-border/80"
                            >
                                <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-xs font-semibold text-foreground">
                                                {item.complaintRef}
                                            </span>
                                            <span
                                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                                            >
                                                {statusMeta.label}
                                            </span>
                                            <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                                                {item.serviceType}
                                            </span>
                                        </div>

                                        <p className="text-xs font-medium text-foreground">
                                            {COMPLAINT_CATEGORY_LABELS[item.category]} · Mechanic:{" "}
                                            <span className="font-semibold">
                                                {item.mechanicName}
                                            </span>
                                        </p>
                                        <p className="line-clamp-2 text-xs text-muted-foreground">
                                            {item.description}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Submitted on {formatDate(item.createdAt)}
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
                                        View Details
                                    </Button>
                                </CardContent>
                            </Card>
                        );
                    })}

                    {pagination.totalPages > 1 && (
                        <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                            <span>
                                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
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

            {/* Customer Complaint Detail Modal */}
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
                                    · {selectedDetail.serviceType}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedDetail(null)}
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                aria-label="Close complaint details"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        <div className="space-y-4 p-5 text-xs">
                            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
                                <div>
                                    <p className="text-[11px] text-muted-foreground">
                                        Mechanic
                                    </p>
                                    <p className="font-semibold text-foreground">
                                        {selectedDetail.mechanicName}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[11px] text-muted-foreground">
                                        Service Reference
                                    </p>
                                    <p className="font-mono font-semibold text-foreground">
                                        {selectedDetail.originalServiceId}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                                    Your Complaint Description
                                </p>
                                <p className="whitespace-pre-line rounded-lg border border-border bg-muted/20 p-3 text-foreground">
                                    {selectedDetail.description}
                                </p>
                            </div>

                            <div>
                                <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                                    Uploaded Evidence
                                </p>
                                <ComplaintEvidenceGallery
                                    attachments={selectedDetail.evidenceAttachments}
                                    emptyText="No evidence files attached."
                                />
                            </div>

                            {(selectedDetail.status === "substantiated" ||
                                selectedDetail.status === "dismissed") && (
                                <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
                                    <p className="text-xs font-semibold text-foreground">
                                        Investigation Outcome
                                    </p>
                                    {selectedDetail.disciplinaryAction && (
                                        <p className="text-xs text-primary font-semibold">
                                            Disciplinary Action:{" "}
                                            {
                                                DISCIPLINARY_ACTION_LABELS[
                                                    selectedDetail
                                                        .disciplinaryAction
                                                ]
                                            }
                                        </p>
                                    )}
                                    {selectedDetail.suspensionStartedAt &&
                                        selectedDetail.suspensionEndsAt && (
                                            <p className="text-[11px] text-muted-foreground">
                                                Suspension Window:{" "}
                                                {formatDate(
                                                    selectedDetail
                                                        .suspensionStartedAt
                                                )}{" "}
                                                –{" "}
                                                {formatDate(
                                                    selectedDetail
                                                        .suspensionEndsAt
                                                )}
                                            </p>
                                        )}
                                    {selectedDetail.investigationDecisionReason && (
                                        <p className="text-xs text-foreground">
                                            Resolution Note:{" "}
                                            {
                                                selectedDetail
                                                    .investigationDecisionReason
                                            }
                                        </p>
                                    )}
                                    <p className="text-[11px] text-muted-foreground">
                                        Reviewed on{" "}
                                        {formatDate(selectedDetail.reviewedAt)}
                                    </p>
                                </div>
                            )}

                            <div className="flex justify-end border-t border-border pt-3">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSelectedDetail(null)}
                                >
                                    Close
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
