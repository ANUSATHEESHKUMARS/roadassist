export interface IAiAssistantRateLimiter {
    consumeAttempt(userId: string, now?: Date): Promise<void>;
}

