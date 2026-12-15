import crypto from "node:crypto";
import {
    AI_RATE_LIMIT_MAX_REQUESTS,
    AI_RATE_LIMIT_WINDOW_MS,
} from "../../application/constants/aiConfig.ts";
import type { IAiAssistantRateLimiter } from "../../application/contracts/IAiAssistantRateLimiter.ts";
import type { ILogger } from "../../application/contracts/ILogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import redisClient from "../redis.ts";
import type { RedisEvalClient } from "./RedisAdminDocumentUploadRateLimiter.ts";

const AI_RATE_LIMIT_LUA = `
local key = KEYS[1]
local nowMs = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local maxRequests = tonumber(ARGV[3])
local member = ARGV[4]

redis.call("ZREMRANGEBYSCORE", key, "-inf", nowMs - windowMs)
local currentCount = redis.call("ZCARD", key)

if currentCount >= maxRequests then
    local ttlMs = redis.call("PTTL", key)
    if ttlMs < 0 then
        redis.call("PEXPIRE", key, windowMs)
    end
    return {0, currentCount}
end

redis.call("ZADD", key, nowMs, member)
redis.call("PEXPIRE", key, windowMs)
return {1, currentCount + 1}
`;

export function buildAiAssistantRateLimitKey(userId: string): string {
    return `ai-assistant:rl:${userId.trim()}`;
}

export class RedisAiAssistantRateLimiter implements IAiAssistantRateLimiter {
    constructor(
        private readonly client: RedisEvalClient = redisClient,
        private readonly logger?: ILogger,
        private readonly maxRequests: number = AI_RATE_LIMIT_MAX_REQUESTS,
        private readonly windowMs: number = AI_RATE_LIMIT_WINDOW_MS,
        private readonly clock: () => Date = () => new Date()
    ) {}

    async consumeAttempt(userId: string, now: Date = this.clock()): Promise<void> {
        const normalizedUserId = userId.trim();
        if (!normalizedUserId) {
            throw new AppError(
                "Authentication required for AI assistant rate limiting.",
                401,
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!this.client.isReady) {
            this.logger?.error("AI assistant request blocked: Redis rate limiter client not ready", {
                userId: normalizedUserId,
            });
            throw new AppError(
                "AI rate-limiting service is temporarily unavailable. Please try again shortly.",
                503,
                "RATE_LIMITER_UNAVAILABLE"
            );
        }

        const key = buildAiAssistantRateLimitKey(normalizedUserId);
        const nowMs = now.getTime();
        const member = `${nowMs}:${crypto.randomUUID()}`;

        let rawResult: unknown;
        try {
            rawResult = await this.client.eval(AI_RATE_LIMIT_LUA, {
                keys: [key],
                arguments: [
                    String(nowMs),
                    String(this.windowMs),
                    String(this.maxRequests),
                    member,
                ],
            });
        } catch (error: unknown) {
            this.logger?.error("AI assistant request blocked: Redis rate-limit eval error", {
                userId: normalizedUserId,
                errorName: error instanceof Error ? error.name : "UNKNOWN_ERROR",
            });
            throw new AppError(
                "AI rate-limiting service is temporarily unavailable. Please try again shortly.",
                503,
                "RATE_LIMITER_UNAVAILABLE"
            );
        }

        const allowed = Array.isArray(rawResult) ? Number(rawResult[0]) : 0;
        if (allowed !== 1) {
            const windowMinutes = Math.max(1, Math.round(this.windowMs / 60_000));
            throw new AppError(
                `AI assistant limit reached (${this.maxRequests} requests per ${windowMinutes} minutes). Please wait before sending another message.`,
                429,
                "AI_RATE_LIMITED"
            );
        }
    }
}

