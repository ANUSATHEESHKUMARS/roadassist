import { MechanicRatingSummaryModel } from "./models/MechanicRatingSummaryModel.js";
import { MechanicReviewModel } from "./models/MechanicReviewModel.js";
import { MechanicReviewReportModel } from "./models/MechanicReviewReportModel.js";

export interface ReviewIndexVerificationResult {
    uniqueServiceReviewIndexExists: boolean;
    uniqueMechanicSummaryIndexExists: boolean;
    uniqueReportPerReporterIndexExists: boolean;
}

function hasIndexNamed(
    indexes: ReadonlyArray<{ name?: string | undefined }>,
    name: string
): boolean {
    return indexes.some((index) => index.name === name);
}

/**
 * Idempotently creates declared review indexes using non-destructive createIndexes()
 * so deployments with autoIndex disabled can apply all required indexes safely.
 */
export async function ensureReviewIndexes(): Promise<ReviewIndexVerificationResult> {
    await Promise.all([
        MechanicReviewModel.createIndexes(),
        MechanicRatingSummaryModel.createIndexes(),
        MechanicReviewReportModel.createIndexes(),
    ]);

    const [reviewIndexes, summaryIndexes, reportIndexes] = await Promise.all([
        MechanicReviewModel.collection.indexes(),
        MechanicRatingSummaryModel.collection.indexes(),
        MechanicReviewReportModel.collection.indexes(),
    ]);

    return {
        uniqueServiceReviewIndexExists: hasIndexNamed(
            reviewIndexes,
            "unique_review_per_service"
        ),
        uniqueMechanicSummaryIndexExists: hasIndexNamed(
            summaryIndexes,
            "unique_rating_summary_per_mechanic"
        ),
        uniqueReportPerReporterIndexExists: hasIndexNamed(
            reportIndexes,
            "unique_report_per_review_and_reporter"
        ),
    };
}

