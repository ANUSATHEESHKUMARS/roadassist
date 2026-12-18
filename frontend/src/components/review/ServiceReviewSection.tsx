import { useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    Clock,
    Loader2,
    Pencil,
    ShieldAlert,
    Star,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RatingReviewModal } from "@/components/review/RatingReviewModal";
import { StarRatingDisplay } from "@/components/review/StarRatingDisplay";
import { reviewService } from "@/services/review/reviewService";
import type {
    ReviewServiceType,
    ServiceReviewEligibility,
} from "@/types/review";
import {
    FEEDBACK_TAG_LABELS,
    getReviewErrorMessage,
    isEditWindowActive,
    isRequestAborted,
} from "@/utils/reviewFormat";
import {
    formatIndiaBookingDate,
    formatIndiaBookingDateTime,
} from "@/utils/scheduledBookingFormat";

interface ServiceReviewSectionProps {
    serviceType: ReviewServiceType;
    serviceId: string;
    serviceStatus?: string;
    mechanicName?: string;
    autoOpenModal?: boolean;
}

export function ServiceReviewSection({
    serviceType,
    serviceId,
    serviceStatus,
    mechanicName,
    autoOpenModal = false,
}: ServiceReviewSectionProps) {
    const canQuery =
        Boolean(serviceId) && (!serviceStatus || serviceStatus === "completed");

    const [eligibility, setEligibility] =
        useState<ServiceReviewEligibility | null>(null);
    const [loading, setLoading] = useState(canQuery);
    const [error, setError] = useState<string | null>(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [reloadTick, setReloadTick] = useState(0);

    const hasAutoOpenedRef = useRef(false);

    useEffect(() => {
        if (!canQuery) return;
        let cancelled = false;
        const controller = new AbortController();

        async function loadEligibility() {
            try {
                const result = await reviewService.getServiceEligibility(
                    serviceType,
                    serviceId,
                    controller.signal
                );
                if (cancelled) return;
                setEligibility(result);
                setError(null);
                if (
                    autoOpenModal &&
                    !hasAutoOpenedRef.current &&
                    result.eligible &&
                    !result.hasReview
                ) {
                    hasAutoOpenedRef.current = true;
                    setModalOpen(true);
                }
            } catch (err) {
                if (cancelled || isRequestAborted(err)) return;
                setError(getReviewErrorMessage(err));
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void loadEligibility();

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [canQuery, serviceType, serviceId, autoOpenModal, reloadTick]);

    if (serviceStatus && serviceStatus !== "completed") {
        return null;
    }

    const handleRetry = () => {
        setLoading(true);
        setError(null);
        setReloadTick((prev) => prev + 1);
    };

    const resolvedMechanicName =
        eligibility?.mechanic?.workshopName ??
        eligibility?.mechanic?.fullName ??
        mechanicName;

    return (
        <Card className="border-border bg-card">
            <CardContent className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                    <div className="flex items-center gap-2">
                        <Star className="h-4 w-4 text-primary" />
                        <h2 className="text-sm font-bold text-foreground">
                            Your Rating &amp; Review
                        </h2>
                    </div>

                    {eligibility?.existingReview &&
                        eligibility.existingReview.status === "published" &&
                        isEditWindowActive(
                            eligibility.canEdit,
                            eligibility.editExpiresAt
                        ) && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setModalOpen(true)}
                            >
                                <Pencil className="h-3.5 w-3.5 mr-1.5" />
                                Edit Review
                            </Button>
                        )}
                </div>

                {loading && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        Checking review availability...
                    </div>
                )}

                {!loading && error && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
                        <span className="flex items-center gap-1.5">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            {error}
                        </span>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRetry}
                        >
                            Retry
                        </Button>
                    </div>
                )}

                {!loading && !error && eligibility && (
                    <>
                        {eligibility.hasReview && eligibility.existingReview ? (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <StarRatingDisplay
                                        averageRating={eligibility.existingReview.rating}
                                        totalRatings={1}
                                        hasRatings={true}
                                        showCount={false}
                                        size="md"
                                    />
                                    <span className="text-[11px] text-muted-foreground">
                                        Submitted{" "}
                                        {formatIndiaBookingDate(
                                            eligibility.existingReview.createdAt
                                        )}
                                        {eligibility.existingReview.isEdited &&
                                            " · Edited"}
                                    </span>
                                </div>

                                {eligibility.existingReview.status === "hidden" && (
                                    <div
                                        role="status"
                                        className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-300"
                                    >
                                        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                                        <span>
                                            This review is currently hidden by moderation and
                                            cannot be edited or displayed publicly.
                                        </span>
                                    </div>
                                )}

                                {eligibility.existingReview.comment && (
                                    <p className="text-xs text-foreground whitespace-pre-line break-words rounded-lg border border-border bg-secondary/30 p-3">
                                        {eligibility.existingReview.comment}
                                    </p>
                                )}

                                {eligibility.existingReview.feedbackTags.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {eligibility.existingReview.feedbackTags.map((tag) => (
                                            <span
                                                key={tag}
                                                className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                                            >
                                                {FEEDBACK_TAG_LABELS[tag] ?? tag}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {eligibility.existingReview.status === "published" &&
                                    eligibility.editExpiresAt && (
                                        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                            <Clock className="h-3.5 w-3.5 text-primary" />
                                            {isEditWindowActive(
                                                eligibility.canEdit,
                                                eligibility.editExpiresAt
                                            )
                                                ? `Editable until ${formatIndiaBookingDateTime(
                                                      eligibility.editExpiresAt
                                                  )}`
                                                : `7-day editing window expired on ${formatIndiaBookingDateTime(
                                                      eligibility.editExpiresAt
                                                  )}`}
                                        </p>
                                    )}
                            </div>
                        ) : eligibility.eligible ? (
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div className="space-y-1">
                                    <p className="text-xs font-medium text-foreground">
                                        How was your service with{" "}
                                        {resolvedMechanicName ?? "your mechanic"}?
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Your honest rating helps fellow vehicle owners choose
                                        trusted mechanics.
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setModalOpen(true)}
                                >
                                    <Star className="h-3.5 w-3.5 mr-1.5" />
                                    Rate &amp; Review Service
                                </Button>
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                {eligibility.reason ??
                                    "Reviews become available once the service is completed."}
                            </p>
                        )}
                    </>
                )}
            </CardContent>

            {eligibility && (
                <RatingReviewModal
                    open={modalOpen}
                    onOpenChange={setModalOpen}
                    mode={
                        eligibility.hasReview && eligibility.existingReview
                            ? "edit"
                            : "create"
                    }
                    serviceType={serviceType}
                    serviceId={serviceId}
                    mechanicName={resolvedMechanicName}
                    existingReview={eligibility.existingReview}
                    onSuccess={handleRetry}
                />
            )}
        </Card>
    );
}
