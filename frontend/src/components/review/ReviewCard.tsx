import { Flag, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import type { PublicMechanicReview } from "@/types/review";
import {
    FEEDBACK_TAG_LABELS,
    REVIEW_SERVICE_TYPE_LABELS,
} from "@/utils/reviewFormat";
import { formatIndiaBookingDate } from "@/utils/scheduledBookingFormat";

interface ReviewCardProps {
    review: PublicMechanicReview;
    onReport?: (review: PublicMechanicReview) => void;
    reportLabel?: string;
}

export function ReviewCard({
    review,
    onReport,
    reportLabel = "Report",
}: ReviewCardProps) {
    return (
        <article className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground break-words">
                            {review.reviewerDisplayName}
                        </span>
                        <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {REVIEW_SERVICE_TYPE_LABELS[review.serviceType] ??
                                review.serviceType}
                        </span>
                        {review.isEdited && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Pencil className="h-3 w-3" />
                                Edited
                            </span>
                        )}
                    </div>

                    <StarRatingDisplay
                        averageRating={review.rating}
                        totalRatings={1}
                        hasRatings={true}
                        showCount={false}
                        size="sm"
                    />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <time
                        dateTime={review.createdAt}
                        className="text-[11px] text-muted-foreground"
                    >
                        {formatIndiaBookingDate(review.createdAt)}
                    </time>

                    {onReport && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                                e.stopPropagation();
                                onReport(review);
                            }}
                            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                            aria-label={`Report review by ${review.reviewerDisplayName}`}
                        >
                            <Flag className="h-3 w-3 mr-1" />
                            {reportLabel}
                        </Button>
                    )}
                </div>
            </div>

            {review.comment && review.comment.trim().length > 0 && (
                <p className="text-xs text-foreground/90 whitespace-pre-line break-words leading-relaxed">
                    {review.comment}
                </p>
            )}

            {review.feedbackTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                    {review.feedbackTags.map((tag) => (
                        <span
                            key={tag}
                            className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                        >
                            {FEEDBACK_TAG_LABELS[tag] ?? tag}
                        </span>
                    ))}
                </div>
            )}
        </article>
    );
}

