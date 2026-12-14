export interface IAdminDocumentUploadRateLimiter {
    /**
     * Atomically checks and records one identity document upload attempt
     * for the given user inside the configured rolling window.
     * Rejects with HTTP 429 when limit is exceeded, or HTTP 503 if unavailable.
     */
    consumeAttempt(userId: string, now: Date): Promise<void>;
}

