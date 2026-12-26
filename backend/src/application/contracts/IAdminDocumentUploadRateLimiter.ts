export interface IAdminDocumentUploadRateLimiter {
    
    consumeAttempt(userId: string, now: Date): Promise<void>;
}

