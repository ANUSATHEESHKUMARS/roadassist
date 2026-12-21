import { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Eye,
    Loader2,
    RefreshCw,
    Search,
    ShieldAlert,
} from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import { AdminComplaintDetailsModal } from "@/components/admin/complaints/AdminComplaintDetailsModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { complaintService } from "@/services/complaint/complaintService";
import { socket } from "@/services/socket/socket";
import {
    COMPLAINT_CATEGORY_LABELS,
    COMPLAINT_CATEGORY_OPTIONS,
    COMPLAINT_STATUS_META,
    type AdminComplaintDetail,
    type AdminComplaintListItem,
    type AdminComplaintStats,
    type ComplaintCategory,
    type ComplaintPagination,
    type ComplaintServiceType,
    type ComplaintStatus,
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

export default function AdminComplaintsPage() {
    const [items, setItems] = useState<AdminComplaintListItem[]>([]);
    const [stats, setStats] = useState<AdminComplaintStats>({
        total: 0,
        pending: 0,
        underReview: 0,
        awaitingMechanicResponse: 0,
        substantiated: 0,
        dismissed: 0,
    });
    const [pagination, setPagination] = useState<ComplaintPagination>({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
    });

    const [searchInput, setSearchInput] = useState("");
    const [statusFilter, setStatusFilter] = useState<ComplaintStatus | "all">(
        "all"
    );
    const [serviceTypeFilter, setServiceTypeFilter] = useState<
        ComplaintServiceType | "all"
    >("all");
    const [categoryFilter, setCategoryFilter] = useState<
        ComplaintCategory | "all"
    >("all");
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedDetail, setSelectedDetail] =
        useState<AdminComplaintDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const loadComplaints = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await complaintService.getAdminComplaints({
                search: searchInput.trim() || undefined,
                status: statusFilter,
                serviceType: serviceTypeFilter,
                category: categoryFilter,
                page,
                limit: 10,
            });
            setItems(res.items);
            setStats(res.stats);
            setPagination(res.pagination);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [categoryFilter, page, searchInput, serviceTypeFilter, statusFilter]);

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
        };
        socket.on("admin_complaint_updated", handleUpdate);
        return () => {
            socket.off("admin_complaint_updated", handleUpdate);
        };
    }, [loadComplaints]);

    const handleOpenDetail = async (id: string) => {
        setDetailLoading(true);
        try {
            const detail = await complaintService.getAdminComplaintDetails(id);
            setSelectedDetail(detail);
        } catch (err) {
            setError(getApiErrorMessage(err));
        } finally {
            setDetailLoading(false);
        }
    };

    const summaryCards = [
        { label: "Total Complaints", value: stats.total },
        { label: "Pending", value: stats.pending },
        { label: "Under Review", value: stats.underReview },
        {
            label: "Awaiting Mechanic",
            value: stats.awaitingMechanicResponse,
        },
        { label: "Substantiated", value: stats.substantiated },
        { label: "Dismissed", value: stats.dismissed },
    ];

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Customer Complaints &amp; Disciplinary Action
                    </h1>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Investigate service complaints, review private evidence, and enforce RoadAssist&apos;s four-stage disciplinary policy.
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

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {summaryCards.map((card) => (
                    <Card key={card.label} className="border-border bg-card">
                        <CardContent className="p-4">
                            <p className="text-[11px] font-medium text-muted-foreground">
                                {card.label}
                            </p>
                            <p className="mt-1 text-2xl font-bold text-foreground">
                                {card.value}
                            </p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Search & Filters */}
            <Card className="border-border bg-card">
                <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="relative">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                        <input
                            type="text"
                            value={searchInput}
                            onChange={(e) => {
                                setSearchInput(e.target.value);
                                setPage(1);
                            }}
                            placeholder="Search complaint ref, ID, or notes..."
                            className="h-9 w-full rounded-lg border border-border bg-input pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                    </div>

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
                        <option value="pending">Pending</option>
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
                        <option value="all">All Service Types</option>
                        <option value="emergency">Emergency</option>
                        <option value="scheduled">Scheduled Booking</option>
                    </select>

                    <select
                        value={categoryFilter}
                        onChange={(e) => {
                            setCategoryFilter(
                                e.target.value as ComplaintCategory | "all"
                            );
                            setPage(1);
                        }}
                        aria-label="Filter complaints by category"
                        className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                    >
                        <option value="all">All Categories</option>
                        {COMPLAINT_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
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
                            No complaints match the current filters
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-border bg-card">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-border bg-muted/30 text-[11px] uppercase tracking-wider text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">Complaint ID</th>
                                    <th className="px-4 py-3">Customer</th>
                                    <th className="px-4 py-3">Mechanic</th>
                                    <th className="px-4 py-3">Service</th>
                                    <th className="px-4 py-3">Category</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Assigned Admin</th>
                                    <th className="px-4 py-3">Submitted</th>
                                    <th className="px-4 py-3 text-right">
                                        Action
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {items.map((item) => {
                                    const meta =
                                        COMPLAINT_STATUS_META[item.status];
                                    return (
                                        <tr
                                            key={item.id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-4 py-3 font-mono font-semibold text-foreground">
                                                {item.complaintRef}
                                            </td>
                                            <td className="px-4 py-3 text-foreground">
                                                {item.customerName}
                                            </td>
                                            <td className="px-4 py-3 text-foreground">
                                                {item.mechanicName}
                                            </td>
                                            <td className="px-4 py-3 capitalize text-muted-foreground">
                                                {item.serviceType}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {
                                                    COMPLAINT_CATEGORY_LABELS[
                                                        item.category
                                                    ]
                                                }
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                                >
                                                    {meta.label}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {item.assignedAdminName ??
                                                    "Unassigned"}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {formatDate(item.createdAt)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        void handleOpenDetail(
                                                            item.id
                                                        )
                                                    }
                                                    disabled={detailLoading}
                                                    className="gap-1.5"
                                                >
                                                    <Eye className="size-3.5" />
                                                    Inspect
                                                </Button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {pagination.totalPages > 1 && (
                        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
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
                </Card>
            )}

            <AdminComplaintDetailsModal
                detail={selectedDetail}
                onClose={() => setSelectedDetail(null)}
                onUpdated={(updated) => {
                    setSelectedDetail(updated);
                    void loadComplaints();
                }}
            />
        </div>
    );
}
