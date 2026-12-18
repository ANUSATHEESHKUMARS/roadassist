import type React from "react";
import { useState } from "react";
import { AlertTriangle, Clock, Loader2 } from "lucide-react";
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
import { StarRatingInput } from "@/components/review/StarRatingInput";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { reviewService } from "@/services/review/reviewService";
import {
    CONSTRUCTIVE_FEEDBACK_TAGS,
    POSITIVE_FEEDBACK_TAGS,
    REVIEW_MAX_COMMENT_LENGTH,
    type FeedbackTag,
    type MechanicReview,
    type ReviewMutationResponse,
    type ReviewServiceType,
    type StarValue,
} from "@/types/review";
import {
    FEEDBACK_TAG_LABELS,
    getReviewErrorMessage,
    isEditWindowActive,
} from "@/utils/reviewFormat";
import { formatIndiaBookingDateTime } from "@/utils/scheduledBookingFormat";

interface RatingReviewModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mode: "create" | "edit";
    serviceType: ReviewServiceType;
    serviceId: string;
    mechanicName?: string;
    existingReview?: MechanicReview;
    onSuccess: (result: ReviewMutationResponse) => void;
}

function RatingReviewForm({
    mode,
    serviceType,
    serviceId,
    mechanicName,
    existingReview,
    onClose,
    onSuccess,
    isSubmitting,
    setIsSubmitting,
}: Omit<RatingReviewModalProps, "open" | "onOpenChange"> & {
    onClose: () => void;
    isSubmitting: boolean;
    setIsSubmitting: (next: boolean) => void;
}) {
    const { showToast } = useOptionalToast();

    const [rating, setRating] = useState<StarValue | 0>(
        mode === "edit" && existingReview ? existingReview.rating : 0
    );
    const [comment, setComment] = useState(
        mode === "edit" && existingReview ? existingReview.comment ?? "" : ""
    );
    const [selectedTags, setSelectedTags] = useState<FeedbackTag[]>(
        mode === "edit" && existingReview ? [...existingReview.feedbackTags] : []
    );
    const [formError, setFormError] = useState<string | null>(null);

    const editExpired =
        mode === "edit" &&
        (!existingReview ||
            !isEditWindowActive(
                existingReview.canEdit,
                existingReview.editExpiresAt
            ));

    const toggleTag = (tag: FeedbackTag) => {
        if (isSubmitting) return;
        setSelectedTags((prev) =>
            prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
        );
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        if (rating === 0) {
            setFormError("Please select a star rating between 1 and 5.");
            return;
        }

        const trimmedComment = comment.trim();
        if (trimmedComment.length > REVIEW_MAX_COMMENT_LENGTH) {
            setFormError(
                `Review comment cannot exceed ${REVIEW_MAX_COMMENT_LENGTH} characters.`
            );
            return;
        }

        if (
            mode === "edit" &&
            (!existingReview ||
                !isEditWindowActive(
                    existingReview.canEdit,
                    existingReview.editExpiresAt
                ))
        ) {
            setFormError("The 7-day editing window for this review has expired.");
            return;
        }

        try {
            setIsSubmitting(true);
            setFormError(null);

            const result =
                mode === "edit" && existingReview
                    ? await reviewService.editReview(existingReview.id, {
                          rating,
                          comment: trimmedComment.length > 0 ? trimmedComment : null,
                          feedbackTags: selectedTags,
                      })
                    : await reviewService.submitReview({
                          serviceType,
                          serviceId,
                          rating,
                          ...(trimmedComment.length > 0
                              ? { comment: trimmedComment }
                              : {}),
                          feedbackTags: selectedTags,
                      });

            showToast(
                mode === "edit"
                    ? "Your review has been updated."
                    : "Thank you! Your review has been submitted.",
                "success"
            );
            onSuccess(result);
            onClose();
        } catch (err) {
            const msg = getReviewErrorMessage(err);
            setFormError(msg);
            showToast(msg, "error");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle>
                    {mode === "edit" ? "Edit Service Review" : "Rate & Review Service"}
                </DialogTitle>
                <DialogDescription>
                    {mechanicName
                        ? `Share your feedback for ${mechanicName} (${serviceType === "scheduled" ? "Scheduled" : "Emergency"} #${serviceId.slice(-8).toUpperCase()}).`
                        : `Rate your ${serviceType} service #${serviceId.slice(-8).toUpperCase()}.`}
                </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "edit" && existingReview?.editExpiresAt && (
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>
                            Editable until{" "}
                            <strong className="text-foreground">
                                {formatIndiaBookingDateTime(
                                    existingReview.editExpiresAt
                                )}
                            </strong>{" "}
                            (deadline does not reset after saving).
                        </span>
                    </div>
                )}

                {editExpired && (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                            This review can no longer be edited because the 7-day editing
                            deadline has passed or moderation restricts editing.
                        </span>
                    </div>
                )}

                <div className="space-y-2">
                    <Label htmlFor="service-rating-input" className="text-xs font-semibold">
                        Overall Rating <span className="text-destructive">*</span>
                    </Label>
                    <StarRatingInput
                        id="service-rating-input"
                        value={rating}
                        onChange={(val) => {
                            setRating(val);
                            if (formError) setFormError(null);
                        }}
                        disabled={isSubmitting || editExpired}
                    />
                </div>

                <div className="space-y-2">
                    <Label className="text-xs font-semibold">
                        Feedback Tags (Optional)
                    </Label>
                    <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                            {POSITIVE_FEEDBACK_TAGS.map((tag) => {
                                const active = selectedTags.includes(tag);
                                return (
                                    <button
                                        key={tag}
                                        type="button"
                                        disabled={isSubmitting || editExpired}
                                        onClick={() => toggleTag(tag)}
                                        aria-pressed={active}
                                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                            active
                                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                                : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                                        }`}
                                    >
                                        {FEEDBACK_TAG_LABELS[tag]}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {CONSTRUCTIVE_FEEDBACK_TAGS.map((tag) => {
                                const active = selectedTags.includes(tag);
                                return (
                                    <button
                                        key={tag}
                                        type="button"
                                        disabled={isSubmitting || editExpired}
                                        onClick={() => toggleTag(tag)}
                                        aria-pressed={active}
                                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                            active
                                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                                : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                                        }`}
                                    >
                                        {FEEDBACK_TAG_LABELS[tag]}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="review-comment-textarea" className="text-xs font-semibold">
                            Written Review (Optional)
                        </Label>
                        <span className="text-[11px] font-mono text-muted-foreground">
                            {comment.trim().length}/{REVIEW_MAX_COMMENT_LENGTH}
                        </span>
                    </div>
                    <textarea
                        id="review-comment-textarea"
                        rows={4}
                        maxLength={REVIEW_MAX_COMMENT_LENGTH}
                        disabled={isSubmitting || editExpired}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Share details about timeliness, repair quality, pricing clarity, or communication..."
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
                    <Button
                        type="submit"
                        disabled={isSubmitting || editExpired}
                    >
                        {isSubmitting && (
                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        )}
                        {mode === "edit" ? "Save Changes" : "Submit Review"}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}

export function RatingReviewModal({
    open,
    onOpenChange,
    mode,
    serviceType,
    serviceId,
    mechanicName,
    existingReview,
    onSuccess,
}: RatingReviewModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!isSubmitting) {
                    onOpenChange(next);
                }
            }}
        >
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto border border-border bg-card text-foreground">
                {open && (
                    <RatingReviewForm
                        key={`${mode}:${serviceType}:${serviceId}:${existingReview?.id ?? "new"}`}
                        mode={mode}
                        serviceType={serviceType}
                        serviceId={serviceId}
                        mechanicName={mechanicName}
                        existingReview={existingReview}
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
