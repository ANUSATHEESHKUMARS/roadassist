import type React from "react";
import { useState } from "react";
import { AlertTriangle, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { reviewService } from "@/services/review/reviewService";
import {
    REVIEW_MAX_REPORT_DETAILS_LENGTH,
    REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH,
    REVIEW_REPORT_REASONS,
    type PublicMechanicReview,
    type ReviewReportItem,
    type ReviewReportReason,
} from "@/types/review";
import {
    getReviewErrorMessage,
    REPORT_REASON_LABELS,
} from "@/utils/reviewFormat";

interface ReviewReportModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    review: PublicMechanicReview | null;
    onSuccess?: (report: ReviewReportItem) => void;
}

function ReviewReportForm({
    review,
    onClose,
    onSuccess,
    isSubmitting,
    setIsSubmitting,
}: {
    review: PublicMechanicReview;
    onClose: () => void;
    onSuccess?: (report: ReviewReportItem) => void;
    isSubmitting: boolean;
    setIsSubmitting: (next: boolean) => void;
}) {
    const { showToast } = useOptionalToast();

    const [reason, setReason] = useState<ReviewReportReason | "">("");
    const [details, setDetails] = useState("");
    const [formError, setFormError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        if (!reason) {
            setFormError("Please select a reason for reporting this review.");
            return;
        }

        const trimmedDetails = details.trim();
        if (
            reason === "other" &&
            trimmedDetails.length < REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH
        ) {
            setFormError(
                `Please provide at least ${REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH} characters describing the issue when selecting Other.`
            );
            return;
        }

        if (trimmedDetails.length > REVIEW_MAX_REPORT_DETAILS_LENGTH) {
            setFormError(
                `Report details cannot exceed ${REVIEW_MAX_REPORT_DETAILS_LENGTH} characters.`
            );
            return;
        }

        try {
            setIsSubmitting(true);
            setFormError(null);

            const created = await reviewService.reportReview(review.id, {
                reason,
                ...(trimmedDetails.length > 0
                    ? { details: trimmedDetails }
                    : {}),
            });

            showToast(
                "Review report submitted for administrator review.",
                "success"
            );
            onSuccess?.(created);
            onClose();
        } catch (err) {
            const message = getReviewErrorMessage(err);
            setFormError(message);
            showToast(message, "error");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle>Report Review</DialogTitle>
                <DialogDescription>
                    Flag review by {review.reviewerDisplayName} for moderation review.
                </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                    <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                    <span>
                        Reporting submits this review to RoadAssist Admins for manual review.
                        It does not automatically remove or alter the review.
                    </span>
                </div>

                <div className="space-y-2">
                    <Label className="text-xs font-semibold">
                        Reason <span className="text-destructive">*</span>
                    </Label>
                    <div
                        className="grid grid-cols-1 gap-1.5"
                        role="radiogroup"
                        aria-label="Report reason"
                    >
                        {REVIEW_REPORT_REASONS.map((option) => {
                            const selected = reason === option;
                            return (
                                <button
                                    key={option}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    disabled={isSubmitting}
                                    onClick={() => {
                                        setReason(option);
                                        if (formError) setFormError(null);
                                    }}
                                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                        selected
                                            ? "border-primary bg-primary/10 text-primary"
                                            : "border-border bg-secondary/30 text-foreground hover:border-primary/40"
                                    }`}
                                >
                                    {REPORT_REASON_LABELS[option]}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="review-report-details" className="text-xs font-semibold">
                            Additional Details{" "}
                            {reason === "other" ? (
                                <span className="text-destructive">*</span>
                            ) : (
                                "(Optional)"
                            )}
                        </Label>
                        <span className="text-[11px] font-mono text-muted-foreground">
                            {details.trim().length}/{REVIEW_MAX_REPORT_DETAILS_LENGTH}
                        </span>
                    </div>
                    <textarea
                        id="review-report-details"
                        rows={3}
                        maxLength={REVIEW_MAX_REPORT_DETAILS_LENGTH}
                        disabled={isSubmitting}
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                        placeholder={
                            reason === "other"
                                ? `Describe the issue (minimum ${REVIEW_REPORT_OTHER_DETAILS_MIN_LENGTH} characters)...`
                                : "Provide helpful context for our moderation team..."
                        }
                        className="w-full rounded-xl border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                    />
                </div>

                {formError && (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{formError}</span>
                    </div>
                )}

                <DialogFooter className="gap-2 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting && (
                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        )}
                        Submit Report
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}

export function ReviewReportModal({
    open,
    onOpenChange,
    review,
    onSuccess,
}: ReviewReportModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);

    return (
        <Dialog
            open={open && review !== null}
            onOpenChange={(next) => {
                if (!isSubmitting) {
                    onOpenChange(next);
                }
            }}
        >
            <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto border border-border bg-card text-foreground">
                {open && review && (
                    <ReviewReportForm
                        key={review.id}
                        review={review}
                        onClose={() => onOpenChange(false)}
                        onSuccess={onSuccess}
                        isSubmitting={isSubmitting}
                        setIsSubmitting={setIsSubmitting}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
