import { DomainError } from "../../errors/DomainError.js";
import {
    createEmptyRatingDistribution,
    STAR_VALUES,
    type RatingDistribution,
} from "../Types/ReviewTypes.js";

export interface MechanicRatingSummaryProps {
    id?: string;
    mechanicId: string;
    ratingSum: number;
    totalRatings: number;
    averageRating: number;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: Date | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export interface CreateSummaryFromDistributionInput {
    id?: string | undefined;
    mechanicId: string;
    ratingDistribution: RatingDistribution;
    lastReviewAt?: Date | undefined;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

function assertNonNegativeInteger(value: unknown, fieldName: string): number {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        !Number.isSafeInteger(value) ||
        value < 0
    ) {
        throw new DomainError(
            `${fieldName} must be a non-negative integer`,
            "INVALID_RATING_SUMMARY"
        );
    }
    return value;
}

function cloneDistribution(
    distribution: RatingDistribution
): RatingDistribution {
    return {
        1: distribution[1],
        2: distribution[2],
        3: distribution[3],
        4: distribution[4],
        5: distribution[5],
    };
}

export class MechanicRatingSummary {
    private constructor(private readonly props: MechanicRatingSummaryProps) {}

    static create(props: MechanicRatingSummaryProps): MechanicRatingSummary {
        if (
            typeof props.mechanicId !== "string" ||
            props.mechanicId.trim().length === 0
        ) {
            throw new DomainError(
                "mechanicId is required for rating summary",
                "INVALID_RATING_SUMMARY"
            );
        }

        const mechanicId = props.mechanicId.trim();
        const totalRatings = assertNonNegativeInteger(
            props.totalRatings,
            "totalRatings"
        );
        const ratingSum = assertNonNegativeInteger(
            props.ratingSum,
            "ratingSum"
        );

        const distribution = cloneDistribution(props.ratingDistribution);
        let distributionCountSum = 0;
        let distributionWeightedSum = 0;

        for (const star of STAR_VALUES) {
            const count = assertNonNegativeInteger(
                distribution[star],
                `ratingDistribution[${star}]`
            );
            distributionCountSum += count;
            distributionWeightedSum += star * count;
        }

        if (distributionCountSum !== totalRatings) {
            throw new DomainError(
                `Distribution count sum (${distributionCountSum}) must equal totalRatings (${totalRatings})`,
                "INVALID_RATING_SUMMARY_INVARIANTS"
            );
        }

        if (distributionWeightedSum !== ratingSum) {
            throw new DomainError(
                `Weighted distribution sum (${distributionWeightedSum}) must equal ratingSum (${ratingSum})`,
                "INVALID_RATING_SUMMARY_INVARIANTS"
            );
        }

        if (totalRatings === 0 && ratingSum !== 0) {
            throw new DomainError(
                "ratingSum must be 0 when totalRatings is 0",
                "INVALID_RATING_SUMMARY_INVARIANTS"
            );
        }

        if (
            typeof props.averageRating !== "number" ||
            !Number.isFinite(props.averageRating)
        ) {
            throw new DomainError(
                "averageRating must be a finite number",
                "INVALID_RATING_SUMMARY"
            );
        }

        const expectedAverage =
            totalRatings === 0 ? 0 : ratingSum / totalRatings;
        if (Math.abs(props.averageRating - expectedAverage) > 1e-9) {
            throw new DomainError(
                `averageRating (${props.averageRating}) must equal derived average (${expectedAverage})`,
                "INVALID_RATING_SUMMARY_INVARIANTS"
            );
        }

        return new MechanicRatingSummary({
            ...(props.id !== undefined ? { id: props.id } : {}),
            mechanicId,
            ratingSum,
            totalRatings,
            averageRating: expectedAverage,
            ratingDistribution: distribution,
            ...(props.lastReviewAt !== undefined
                ? { lastReviewAt: new Date(props.lastReviewAt.getTime()) }
                : {}),
            ...(props.createdAt !== undefined
                ? { createdAt: new Date(props.createdAt.getTime()) }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: new Date(props.updatedAt.getTime()) }
                : {}),
        });
    }

    static fromDistribution(
        input: CreateSummaryFromDistributionInput
    ): MechanicRatingSummary {
        let totalRatings = 0;
        let ratingSum = 0;
        const distribution = cloneDistribution(input.ratingDistribution);

        for (const star of STAR_VALUES) {
            const count = assertNonNegativeInteger(
                distribution[star],
                `ratingDistribution[${star}]`
            );
            totalRatings += count;
            ratingSum += star * count;
        }

        const averageRating = totalRatings === 0 ? 0 : ratingSum / totalRatings;

        return MechanicRatingSummary.create({
            ...(input.id !== undefined ? { id: input.id } : {}),
            mechanicId: input.mechanicId,
            ratingSum,
            totalRatings,
            averageRating,
            ratingDistribution: distribution,
            lastReviewAt: input.lastReviewAt,
            createdAt: input.createdAt,
            updatedAt: input.updatedAt,
        });
    }

    static createEmpty(mechanicId: string): MechanicRatingSummary {
        return MechanicRatingSummary.create({
            mechanicId,
            ratingSum: 0,
            totalRatings: 0,
            averageRating: 0,
            ratingDistribution: createEmptyRatingDistribution(),
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get mechanicId(): string {
        return this.props.mechanicId;
    }

    get ratingSum(): number {
        return this.props.ratingSum;
    }

    get totalRatings(): number {
        return this.props.totalRatings;
    }

    get averageRating(): number {
        return this.props.averageRating;
    }

    get hasRatings(): boolean {
        return this.props.totalRatings > 0;
    }

    get publicAverageRating(): number | null {
        return this.props.totalRatings > 0 ? this.props.averageRating : null;
    }

    get ratingDistribution(): RatingDistribution {
        return cloneDistribution(this.props.ratingDistribution);
    }

    get lastReviewAt(): Date | undefined {
        return this.props.lastReviewAt
            ? new Date(this.props.lastReviewAt.getTime())
            : undefined;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt
            ? new Date(this.props.createdAt.getTime())
            : undefined;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt
            ? new Date(this.props.updatedAt.getTime())
            : undefined;
    }

    toObject(): MechanicRatingSummaryProps {
        return {
            ...this.props,
            ratingDistribution: this.ratingDistribution,
        };
    }
}

