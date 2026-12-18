import type { IMechanicRatingSummaryRepository } from "../../domain/repositories/IMechanicRatingSummaryRepository.js";
import type { IMechanicReviewRepository } from "../../domain/repositories/IMechanicReviewRepository.js";
import { MechanicRatingSummary } from "../../domain/User/entities/MechanicRatingSummary.js";
import type { DiscoverySortOption } from "../../domain/User/Types/ReviewTypes.js";
import type { ITransactionManager } from "../../infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";
import {
    DEFAULT_BAYESIAN_RANKING_CONFIG,
    type BayesianRankingConfig,
} from "../constants/reviewConfig.js";

export interface DiscoverySortableCandidate {
    mechanicId: string;
    distanceKm: number;
    experienceYears?: number | undefined;
    ratingSum: number;
    totalRatings: number;
    averageRating: number;
}

function isRetryableTransactionError(error: unknown): boolean {
    if (error instanceof ResourceConflictError) {
        return error.code === "RATING_SUMMARY_UPSERT_CONFLICT";
    }

    if (typeof error !== "object" || error === null) {
        return false;
    }

    const record = error as {
        code?: unknown;
        errorLabels?: unknown;
        cause?: unknown;
    };

    if (record.code === 112) {
        return true;
    }

    if (
        Array.isArray(record.errorLabels) &&
        record.errorLabels.includes("TransientTransactionError")
    ) {
        return true;
    }

    return record.cause ? isRetryableTransactionError(record.cause) : false;
}

export class RatingSummaryService {
    constructor(
        private readonly mechanicReviewRepository: IMechanicReviewRepository,
        private readonly mechanicRatingSummaryRepository: IMechanicRatingSummaryRepository,
        private readonly rankingConfig: BayesianRankingConfig = DEFAULT_BAYESIAN_RANKING_CONFIG
    ) {}

    /**
     * Pure Bayesian weighted ranking score calculation using stored ratingSum,
     * totalRatings, and explicit mathematical priors without altering real customer counts.
     */
    static calculateBayesianWeightedScore(
        ratingSum: number,
        totalRatings: number,
        config: BayesianRankingConfig = DEFAULT_BAYESIAN_RANKING_CONFIG
    ): number {
        if (
            !Number.isFinite(config.referenceRating) ||
            config.referenceRating < 1 ||
            config.referenceRating > 5
        ) {
            throw new BadRequest(
                "Bayesian referenceRating must be between 1 and 5",
                "INVALID_RANKING_CONFIG"
            );
        }

        if (
            !Number.isFinite(config.confidenceWeight) ||
            config.confidenceWeight <= 0
        ) {
            throw new BadRequest(
                "Bayesian confidenceWeight must be positive",
                "INVALID_RANKING_CONFIG"
            );
        }

        if (!Number.isSafeInteger(totalRatings) || totalRatings < 0) {
            throw new BadRequest(
                "totalRatings must be a non-negative integer",
                "INVALID_RANKING_INPUT"
            );
        }

        if (!Number.isSafeInteger(ratingSum) || ratingSum < 0) {
            throw new BadRequest(
                "ratingSum must be a non-negative integer",
                "INVALID_RANKING_INPUT"
            );
        }

        if (ratingSum > totalRatings * 5) {
            throw new BadRequest(
                "ratingSum cannot exceed 5 * totalRatings",
                "INVALID_RANKING_INPUT"
            );
        }

        return (
            (ratingSum + config.referenceRating * config.confidenceWeight) /
            (totalRatings + config.confidenceWeight)
        );
    }

    calculateBayesianWeightedScore(
        ratingSum: number,
        totalRatings: number,
        config: BayesianRankingConfig = this.rankingConfig
    ): number {
        return RatingSummaryService.calculateBayesianWeightedScore(
            ratingSum,
            totalRatings,
            config
        );
    }

    calculateBayesianWeightedScoreFromSummary(
        summary: MechanicRatingSummary,
        config: BayesianRankingConfig = this.rankingConfig
    ): number {
        return this.calculateBayesianWeightedScore(
            summary.ratingSum,
            summary.totalRatings,
            config
        );
    }

    /**
     * Pure deterministic sorting comparator for mechanic discovery.
     * Preserves input array immutability.
     */
    static sortDiscoveryCandidates<T extends DiscoverySortableCandidate>(
        candidates: readonly T[],
        sortBy: DiscoverySortOption,
        config: BayesianRankingConfig = DEFAULT_BAYESIAN_RANKING_CONFIG
    ): T[] {
        const sorted = [...candidates];

        sorted.sort((a, b) => {
            switch (sortBy) {
                case "recommended": {
                    const scoreA =
                        RatingSummaryService.calculateBayesianWeightedScore(
                            a.ratingSum,
                            a.totalRatings,
                            config
                        );
                    const scoreB =
                        RatingSummaryService.calculateBayesianWeightedScore(
                            b.ratingSum,
                            b.totalRatings,
                            config
                        );
                    if (scoreB !== scoreA) {
                        return scoreB - scoreA;
                    }
                    if (b.totalRatings !== a.totalRatings) {
                        return b.totalRatings - a.totalRatings;
                    }
                    if (a.distanceKm !== b.distanceKm) {
                        return a.distanceKm - b.distanceKm;
                    }
                    return a.mechanicId.localeCompare(b.mechanicId);
                }

                case "highest_rated": {
                    const hasA = a.totalRatings > 0 ? 1 : 0;
                    const hasB = b.totalRatings > 0 ? 1 : 0;
                    if (hasB !== hasA) {
                        return hasB - hasA;
                    }
                    if (b.averageRating !== a.averageRating) {
                        return b.averageRating - a.averageRating;
                    }
                    if (b.totalRatings !== a.totalRatings) {
                        return b.totalRatings - a.totalRatings;
                    }
                    if (a.distanceKm !== b.distanceKm) {
                        return a.distanceKm - b.distanceKm;
                    }
                    return a.mechanicId.localeCompare(b.mechanicId);
                }

                case "most_ratings": {
                    if (b.totalRatings !== a.totalRatings) {
                        return b.totalRatings - a.totalRatings;
                    }
                    if (b.averageRating !== a.averageRating) {
                        return b.averageRating - a.averageRating;
                    }
                    if (a.distanceKm !== b.distanceKm) {
                        return a.distanceKm - b.distanceKm;
                    }
                    return a.mechanicId.localeCompare(b.mechanicId);
                }

                case "experience": {
                    const expA = a.experienceYears ?? 0;
                    const expB = b.experienceYears ?? 0;
                    if (expB !== expA) {
                        return expB - expA;
                    }
                    if (a.distanceKm !== b.distanceKm) {
                        return a.distanceKm - b.distanceKm;
                    }
                    return a.mechanicId.localeCompare(b.mechanicId);
                }

                case "nearest":
                default: {
                    if (a.distanceKm !== b.distanceKm) {
                        return a.distanceKm - b.distanceKm;
                    }
                    return a.mechanicId.localeCompare(b.mechanicId);
                }
            }
        });

        return sorted;
    }

    sortDiscoveryCandidates<T extends DiscoverySortableCandidate>(
        candidates: readonly T[],
        sortBy: DiscoverySortOption,
        config: BayesianRankingConfig = this.rankingConfig
    ): T[] {
        return RatingSummaryService.sortDiscoveryCandidates(
            candidates,
            sortBy,
            config
        );
    }

    /**
     * Recomputes the authoritative mechanic rating summary strictly from published
     * reviews within the supplied transaction session.
     */
    async recalculateAndPersistSummary(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicRatingSummary> {
        const stats =
            await this.mechanicReviewRepository.aggregatePublishedStatsByMechanic(
                mechanicId,
                transaction
            );

        const summary = MechanicRatingSummary.fromDistribution({
            mechanicId: stats.mechanicId,
            ratingDistribution: stats.ratingDistribution,
            lastReviewAt: stats.lastReviewAt,
        });

        return this.mechanicRatingSummaryRepository.upsertSummary(
            summary,
            transaction
        );
    }

    async getSummaryOrEmpty(mechanicId: string): Promise<MechanicRatingSummary> {
        const existing =
            await this.mechanicRatingSummaryRepository.findByMechanicId(
                mechanicId
            );
        return existing ?? MechanicRatingSummary.createEmpty(mechanicId);
    }

    async getSummariesMap(
        mechanicIds: readonly string[]
    ): Promise<Map<string, MechanicRatingSummary>> {
        return this.mechanicRatingSummaryRepository.findByMechanicIds(
            mechanicIds
        );
    }

    /**
     * Executes a review write + summary recalculation transaction with bounded
     * retries on transient write conflicts / concurrent summary initialization,
     * while failing fast on duplicate-review or domain validation conflicts.
     */
    async runTransactionalMutationWithRetry<T>(
        transactionManager: ITransactionManager,
        operation: (transaction: ITransactionContext) => Promise<T>,
        maxRetries = 2
    ): Promise<T> {
        let attempt = 0;

        while (true) {
            try {
                return await transactionManager.execute(operation);
            } catch (error: unknown) {
                if (attempt < maxRetries && isRetryableTransactionError(error)) {
                    attempt += 1;
                    continue;
                }
                throw error;
            }
        }
    }
}

