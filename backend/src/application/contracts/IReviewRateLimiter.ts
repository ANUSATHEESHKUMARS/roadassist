export interface IReviewRateLimiter {
    consumeSubmissionAttempt(userId: string, now?: Date): Promise<void>;
    consumeReportAttempt(userId: string, now?: Date): Promise<void>;
}
