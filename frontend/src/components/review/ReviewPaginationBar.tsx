import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReviewPagination } from "@/types/review";

interface ReviewPaginationBarProps {
    pagination: ReviewPagination;
    onPageChange: (page: number) => void;
    itemLabel?: string;
    disabled?: boolean;
}

export function ReviewPaginationBar({
    pagination,
    onPageChange,
    itemLabel = "items",
    disabled = false,
}: ReviewPaginationBarProps) {
    if (pagination.total === 0 && pagination.totalPages <= 1) {
        return null;
    }

    const startItem =
        pagination.total === 0
            ? 0
            : (pagination.page - 1) * pagination.limit + 1;
    const endItem = Math.min(
        pagination.page * pagination.limit,
        pagination.total
    );

    return (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-border text-xs text-muted-foreground">
            <span>
                Showing <strong className="text-foreground">{startItem}</strong>
                –<strong className="text-foreground">{endItem}</strong> of{" "}
                <strong className="text-foreground">{pagination.total}</strong>{" "}
                {itemLabel}
            </span>

            <div className="flex items-center gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled || !pagination.hasPrevPage || pagination.page <= 1}
                    onClick={() => onPageChange(pagination.page - 1)}
                    aria-label="Previous page"
                >
                    <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                    Prev
                </Button>

                <span className="px-2 font-medium text-foreground">
                    Page {pagination.page} of {Math.max(1, pagination.totalPages)}
                </span>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                        disabled ||
                        !pagination.hasNextPage ||
                        pagination.page >= pagination.totalPages
                    }
                    onClick={() => onPageChange(pagination.page + 1)}
                    aria-label="Next page"
                >
                    Next
                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
            </div>
        </div>
    );
}

