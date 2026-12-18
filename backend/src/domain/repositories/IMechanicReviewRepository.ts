import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { MechanicReview } from "../User/entities/MechanicReview.js";
import type {
    RatingDistribution,
    ReviewServiceType,
    ReviewStatus,
    StarValue,
} from "../User/Types/ReviewTypes.js";

export interface ReviewServiceReference {
    serviceType: ReviewServiceType;
    serviceId: string;
}

export interface MechanicWrittenReviewPreview {
    id: string;
    mechanicId: string;
    customerId: string;
    serviceType: ReviewServiceType;
    rating: StarValue;
    comment: string;
    createdAt: Date;
    editedAt?: Date | undefined;
}

export interface PublishedMechanicReviewsQuery {
    mechanicId: string;
    page: number;
    limit: number;
    rating?: StarValue | undefined;
    serviceType?: ReviewServiceType | undefined;
    writtenOnly?: boolean | undefined;
    sortBy?: "recent" | "highest" | "lowest" | undefined;
}

export interface AdminReviewsQuery {
    page: number;
    limit: number;
    status?: ReviewStatus | "all" | undefined;
    serviceType?: ReviewServiceType | "all" | undefined;
    mechanicId?: string | undefined;
    customerId?: string | undefined;
    matchedUserIds?: readonly string[] | undefined;
    rating?: StarValue | undefined;
    minRating?: StarValue | undefined;
    maxRating?: StarValue | undefined;
    hasOpenReports?: boolean | undefined;
    openReportReviewIds?: readonly string[] | undefined;
    reviewIds?: readonly string[] | undefined;
    fromDate?: Date | undefined;
    toDate?: Date | undefined;
    sortBy?: "newest" | "oldest" | "highest_rating" | "lowest_rating" | undefined;
}

export interface AggregatedPublishedRatingStats {
    mechanicId: string;
    ratingSum: number;
    totalRatings: number;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: Date | undefined;
}

export interface IMechanicReviewRepository {
    create(
        review: MechanicReview,
        transaction?: ITransactionContext
    ): Promise<MechanicReview>;

    findById(
        reviewId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null>;

    findByIds(reviewIds: readonly string[]): Promise<MechanicReview[]>;

    findByServiceReference(
        serviceType: ReviewServiceType,
        serviceId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null>;

    findPublishedByMechanicPaginated(
        query: PublishedMechanicReviewsQuery
    ): Promise<{ reviews: MechanicReview[]; total: number }>;

    findByCustomerIdPaginated(
        customerId: string,
        page: number,
        limit: number
    ): Promise<{ reviews: MechanicReview[]; total: number }>;

    findByServiceReferences(
        references: readonly ReviewServiceReference[]
    ): Promise<MechanicReview[]>;

    findLatestPublishedWrittenPreviewsByMechanicIds(
        mechanicIds: readonly string[]
    ): Promise<Map<string, MechanicWrittenReviewPreview>>;

    updateContent(
        review: MechanicReview,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null>;

    updateModerationStatus(
        review: MechanicReview,
        expectedPreviousStatus: ReviewStatus,
        transaction?: ITransactionContext
    ): Promise<MechanicReview | null>;

    aggregatePublishedStatsByMechanic(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<AggregatedPublishedRatingStats>;

    countPublishedWrittenByMechanic(mechanicId: string): Promise<number>;

    findForAdmin(
        query: AdminReviewsQuery
    ): Promise<{ reviews: MechanicReview[]; total: number }>;

    countByStatus(): Promise<{
        total: number;
        published: number;
        hidden: number;
    }>;
}

