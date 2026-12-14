import crypto from "node:crypto";
import type { IAdminDocumentUploadRateLimiter } from "../../application/contracts/IAdminDocumentUploadRateLimiter.ts";
import type { ILogger } from "../../application/contracts/ILogger.ts";
import {
    ADMIN_IDENTITY_UPLOAD_RATE_LIMIT_MAX,
    ADMIN_IDENTITY_UPLOAD_RATE_LIMIT_WINDOW_MS,
} from "../../application/constants/adminApplicationConfig.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import redisClient from "../redis.ts";

export interface RedisEvalClient {
    readonly isReady: boolean;
    eval(
        script: string,
        options: { keys: string[]; arguments: string[] }
    ): Promise<unknown>;
}

const SLIDING_WINDOW_RATE_LIMIT_LUA = `
local key = KEYS[1]
local nowMs = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local maxAttempts = tonumber(ARGV[3])
local member = ARGV[4]

redis.call("ZREMRANGEBYSCORE", key, "-inf", nowMs - windowMs)
local currentCount = redis.call("ZCARD", key)

if currentCount >= maxAttempts then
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

export function buildAdminDocumentUploadRateLimitKey(userId: string): string {
    return `admin-app:doc-upload-rl:${userId.trim()}`;
}

export class RedisAdminDocumentUploadRateLimiter
    implements IAdminDocumentUploadRateLimiter
{
    constructor(
        private readonly client: RedisEvalClient = redisClient,
        private readonly logger?: ILogger,
        private readonly maxAttempts: number = ADMIN_IDENTITY_UPLOAD_RATE_LIMIT_MAX,
        private readonly windowMs: number = ADMIN_IDENTITY_UPLOAD_RATE_LIMIT_WINDOW_MS
    ) {}

    async consumeAttempt(userId: string, now: Date): Promise<void> {
        const normalizedUserId = userId.trim();
        if (!normalizedUserId) {
            throw new AppError(
                "Authentication required for upload rate limiting",
                401,
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!this.client.isReady) {
            this.logger?.error(
                "Admin identity document upload blocked: Redis rate limiter client not ready",
                { userId: normalizedUserId }
            );
            throw new AppError(
                "Upload rate-limiting service is temporarily unavailable. Please try again shortly",
                503,
                "RATE_LIMITER_UNAVAILABLE"
            );
        }

        const key = buildAdminDocumentUploadRateLimitKey(normalizedUserId);
        const nowMs = now.getTime();
        const member = `${nowMs}:${crypto.randomUUID()}`;

        let rawResult: unknown;
        try {
            rawResult = await this.client.eval(SLIDING_WINDOW_RATE_LIMIT_LUA, {
                keys: [key],
                arguments: [
                    String(nowMs),
                    String(this.windowMs),
                    String(this.maxAttempts),
                    member,
                ],
            });
        } catch (error: unknown) {
            this.logger?.error(
                "Admin identity document upload blocked: Redis rate-limit evaluation error",
                {
                    userId: normalizedUserId,
                    errorName:
                        error instanceof Error ? error.name : "UNKNOWN_ERROR",
                }
            );
            throw new AppError(
                "Upload rate-limiting service is temporarily unavailable. Please try again shortly",
                503,
                "RATE_LIMITER_UNAVAILABLE"
            );
        }

        const allowed = Array.isArray(rawResult) ? Number(rawResult[0]) : 0;
        if (allowed !== 1) {
            throw new AppError(
                "Upload rate limit exceeded. Maximum 10 uploads per hour allowed",
                429,
                "ADMIN_DOCUMENT_UPLOAD_RATE_LIMITED"
            );
        }
    }
}

