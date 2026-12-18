import { Eye, EyeOff, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import type { AdminReviewActionRequest } from "@/components/admin/reviews/AdminReviewModerationModal";
import {
    ADMIN_REVIEW_SORT_OPTIONS,
    type AdminReviewListResponse,
    type AdminReviewSortOption,
    type ReviewServiceType,
    type ReviewStatus,
    type StarValue,
} from "@/types/review";
import {
    ADMIN_REVIEW_SORT_LABELS,
    isValidObjectIdFormat,
    REVIEW_SERVICE_TYPE_LABELS,
    REVIEW_STATUS_META,
} from "@/utils/reviewFormat";
import { formatIndiaBookingDate } from "@/utils/scheduledBookingFormat";

export interface AdminReviewsFiltersState {
    searchInput: string;
    mechanicIdInput: string;
    customerIdInput: string;
    rating: StarValue | "";
    serviceType: ReviewServiceType | "all";
    status: ReviewStatus | "all";
    hasOpenReports: "all" | "true" | "false";
    fromDate: string;
    toDate: string;
    sortBy: AdminReviewSortOption;
}

interface AdminReviewsTableSectionProps {
    filters: AdminReviewsFiltersState;
    page: number;
    limit: number;
    data: AdminReviewListResponse | null;
    loading: boolean;
    error: string | null;
    onFilterChange: (patch: Partial<AdminReviewsFiltersState>) => void;
    onResetFilters: () => void;
    onPageChange: (page: number) => void;
    onLimitChange: (limit: number) => void;
    onRetry: () => void;
    onOpenDetails: (reviewId: string) => void;
    onRequestAction: (action: AdminReviewActionRequest) => void;
}

export function AdminReviewsTableSection({
    filters,
    limit,
    data,
    loading,
    error,
    onFilterChange,
    onResetFilters,
    onPageChange,
    onLimitChange,
    onRetry,
    onOpenDetails,
    onRequestAction,
}: AdminReviewsTableSectionProps) {
    const mechanicIdInvalid =
        filters.mechanicIdInput.trim().length > 0 &&
        !isValidObjectIdFormat(filters.mechanicIdInput);
    const customerIdInvalid =
        filters.customerIdInput.trim().length > 0 &&
        !isValidObjectIdFormat(filters.customerIdInput);

    return (
        <div className="space-y-4">
            <Card className="border-border bg-card">
                <CardContent className="p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div className="relative">
                            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                aria-label="Search mechanic or customer name"
                                placeholder="Search mechanic or customer..."
                                value={filters.searchInput}
                                onChange={(e) =>
                                    onFilterChange({ searchInput: e.target.value })
                                }
                                className="pl-8 h-9 text-xs"
                            />
                        </div>

                        <div>
                            <Input
                                aria-label="Filter by mechanic ID"
                                placeholder="Mechanic ID (24-hex ObjectId)"
                                value={filters.mechanicIdInput}
                                onChange={(e) =>
                                    onFilterChange({ mechanicIdInput: e.target.value })
                                }
                                className="h-9 text-xs font-mono"
                            />
                            {mechanicIdInvalid && (
                                <p className="text-[11px] text-amber-400 mt-1">
                                    Enter a valid 24-character hex Mechanic ID
                                </p>
                            )}
                        </div>

                        <div>
                            <Input
                                aria-label="Filter by customer ID"
                                placeholder="Customer ID (24-hex ObjectId)"
                                value={filters.customerIdInput}
                                onChange={(e) =>
                                    onFilterChange({ customerIdInput: e.target.value })
                                }
                                className="h-9 text-xs font-mono"
                            />
                            {customerIdInvalid && (
                                <p className="text-[11px] text-amber-400 mt-1">
                                    Enter a valid 24-character hex Customer ID
                                </p>
                            )}
                        </div>

                        <select
                            aria-label="Filter by rating"
                            value={filters.rating}
                            onChange={(e) =>
                                onFilterChange({
                                    rating: e.target.value
                                        ? (Number(e.target.value) as StarValue)
                                        : "",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="">All Star Ratings</option>
                            <option value="5">5 Stars</option>
                            <option value="4">4 Stars</option>
                            <option value="3">3 Stars</option>
                            <option value="2">2 Stars</option>
                            <option value="1">1 Star</option>
                        </select>

                        <select
                            aria-label="Filter by service type"
                            value={filters.serviceType}
                            onChange={(e) =>
                                onFilterChange({
                                    serviceType: e.target.value as
                                        | ReviewServiceType
                                        | "all",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="all">All Service Types</option>
                            <option value="scheduled">Scheduled Service</option>
                            <option value="emergency">Emergency Assistance</option>
                        </select>

                        <select
                            aria-label="Filter by publication status"
                            value={filters.status}
                            onChange={(e) =>
                                onFilterChange({
                                    status: e.target.value as ReviewStatus | "all",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="all">All Publication Statuses</option>
                            <option value="published">Published</option>
                            <option value="hidden">Hidden</option>
                        </select>

                        <select
                            aria-label="Filter by open reports"
                            value={filters.hasOpenReports}
                            onChange={(e) =>
                                onFilterChange({
                                    hasOpenReports: e.target.value as
                                        | "all"
                                        | "true"
                                        | "false",
                                })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="all">All Report States</option>
                            <option value="true">With Open Reports</option>
                            <option value="false">No Open Reports</option>
                        </select>

                        <input
                            aria-label="From date"
                            type="date"
                            value={filters.fromDate}
                            onChange={(e) =>
                                onFilterChange({ fromDate: e.target.value })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        />

                        <input
                            aria-label="To date"
                            type="date"
                            value={filters.toDate}
                            onChange={(e) =>
                                onFilterChange({ toDate: e.target.value })
                            }
                            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        />

                        <div className="flex items-center gap-2">
                            <select
                                aria-label="Sort admin reviews"
                                value={filters.sortBy}
                                onChange={(e) =>
                                    onFilterChange({
                                        sortBy: e.target
                                            .value as AdminReviewSortOption,
                                    })
                                }
                                className="h-9 flex-1 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                            >
                                {ADMIN_REVIEW_SORT_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                        {ADMIN_REVIEW_SORT_LABELS[opt]}
                                    </option>
                                ))}
                            </select>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={onResetFilters}
                            >
                                Reset
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex items-center justify-between gap-3 text-xs text-destructive"
                >
                    <span>{error}</span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetry}
                    >
                        Retry
                    </Button>
                </div>
            )}

            <Card className="border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-border">
                                <TableHead className="text-xs">Mechanic / Workshop</TableHead>
                                <TableHead className="text-xs">Customer</TableHead>
                                <TableHead className="text-xs">Rating</TableHead>
                                <TableHead className="text-xs">Service</TableHead>
                                <TableHead className="text-xs">Publication</TableHead>
                                <TableHead className="text-xs">Open Reports</TableHead>
                                <TableHead className="text-xs">Date</TableHead>
                                <TableHead className="text-xs text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={8}
                                        className="text-center py-8 text-xs text-muted-foreground"
                                    >
                                        Loading reviews...
                                    </TableCell>
                                </TableRow>
                            ) : !data || data.reviews.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={8}
                                        className="text-center py-8 text-xs text-muted-foreground"
                                    >
                                        No reviews match the selected filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                data.reviews.map((item) => {
                                    const statusMeta = REVIEW_STATUS_META[item.status];
                                    return (
                                        <TableRow
                                            key={item.id}
                                            className="border-border text-xs"
                                        >
                                            <TableCell>
                                                <p className="font-semibold text-foreground">
                                                    {item.mechanic.workshopName ??
                                                        item.mechanic.fullName}
                                                </p>
                                                {item.mechanic.workshopName && (
                                                    <p className="text-[11px] text-muted-foreground">
                                                        {item.mechanic.fullName}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-foreground">
                                                {item.customer.fullName}
                                            </TableCell>
                                            <TableCell>
                                                <StarRatingDisplay
                                                    averageRating={item.rating}
                                                    totalRatings={1}
                                                    hasRatings={true}
                                                    showCount={false}
                                                    size="sm"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <span className="text-foreground">
                                                    {
                                                        REVIEW_SERVICE_TYPE_LABELS[
                                                            item.serviceType
                                                        ]
                                                    }
                                                </span>
                                                <p className="font-mono text-[11px] text-muted-foreground">
                                                    #{item.serviceId.slice(-8).toUpperCase()}
                                                </p>
                                            </TableCell>
                                            <TableCell>
                                                <span
                                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                                                >
                                                    {statusMeta.label}
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                {item.openReportsCount > 0 ? (
                                                    <span className="inline-flex items-center rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                                                        {item.openReportsCount} Open
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground">
                                                        0
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground whitespace-nowrap">
                                                {formatIndiaBookingDate(item.createdAt)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            onOpenDetails(item.id)
                                                        }
                                                    >
                                                        <Eye className="h-3.5 w-3.5 mr-1" />
                                                        Details
                                                    </Button>

                                                    {item.status === "published" ? (
                                                        <Button
                                                            type="button"
                                                            variant="destructive"
                                                            size="sm"
                                                            onClick={() =>
                                                                onRequestAction({
                                                                    kind: "hide",
                                                                    reviewId: item.id,
                                                                    rating: item.rating,
                                                                    mechanicName:
                                                                        item.mechanic
                                                                            .workshopName ??
                                                                        item.mechanic
                                                                            .fullName,
                                                                })
                                                            }
                                                        >
                                                            <EyeOff className="h-3.5 w-3.5 mr-1" />
                                                            Hide
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() =>
                                                                onRequestAction({
                                                                    kind: "restore",
                                                                    reviewId: item.id,
                                                                    rating: item.rating,
                                                                    mechanicName:
                                                                        item.mechanic
                                                                            .workshopName ??
                                                                        item.mechanic
                                                                            .fullName,
                                                                })
                                                            }
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5 mr-1" />
                                                            Restore
                                                        </Button>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {data && (
                    <div className="px-4 py-2">
                        <UserPagination
                            currentPage={data.pagination.page}
                            totalPages={Math.max(1, data.pagination.totalPages)}
                            totalRecords={data.pagination.total}
                            pageSize={limit}
                            itemLabel="reviews"
                            disabled={loading}
                            onPageChange={onPageChange}
                            onPageSizeChange={onLimitChange}
                        />
                    </div>
                )}
            </Card>
        </div>
    );
}

