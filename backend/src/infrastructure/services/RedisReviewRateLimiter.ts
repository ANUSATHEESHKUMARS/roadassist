import crypto from "node:crypto";
import type { ILogger } from "../../application/contracts/ILogger.ts";
import type { IReviewRateLimiter } from "../../application/contracts/IReviewRateLimiter.ts";
import {
    REVIEW_REPORT_RATE_LIMIT_MAX,
    REVIEW_REPORT_RATE_LIMIT_WINDOW_MS,
    REVIEW_SUBMISSION_RATE_LIMIT_MAX,
    REVIEW_SUBMISSION_RATE_LIMIT_WINDOW_MS,
} from "../../application/constants/reviewConfig.js";
import { AppError } from "../../shared/errors/AppError.js";
import redisClient from "../redis.ts";

export interface RedisReviewEvalClient {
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

export function buildReviewSubmissionRateLimitKey(userId: string): string {
    return `review:submit-rl:${userId.trim()}`;
}

export function buildReviewReportRateLimitKey(userId: string): string {
    return `review:report-rl:${userId.trim()}`;
}

export class RedisReviewRateLimiter implements IReviewRateLimiter {
    constructor(
        private readonly client: RedisReviewEvalClient = redisClient,
        private readonly logger?: ILogger,
        private readonly maxAttempts: number = REVIEW_SUBMISSION_RATE_LIMIT_MAX,
        private readonly windowMs: number = REVIEW_SUBMISSION_RATE_LIMIT_WINDOW_MS,
        private readonly reportMaxAttempts: number = REVIEW_REPORT_RATE_LIMIT_MAX,
        private readonly reportWindowMs: number = REVIEW_REPORT_RATE_LIMIT_WINDOW_MS
    ) {}

    async consumeSubmissionAttempt(
        userId: string,
        now: Date = new Date()
    ): Promise<void> {
        await this.consumeScopedAttempt({
            userId,
            key: buildReviewSubmissionRateLimitKey(userId),
            maxAttempts: this.maxAttempts,
            windowMs: this.windowMs,
            actionLabel: "submission",
            exceededCode: "REVIEW_SUBMISSION_RATE_LIMITED",
            exceededMessage:
                "Review submission limit exceeded. Please try again later",
            now,
        });
    }

    async consumeReportAttempt(
        userId: string,
        now: Date = new Date()
    ): Promise<void> {
        await this.consumeScopedAttempt({
            userId,
            key: buildReviewReportRateLimitKey(userId),
            maxAttempts: this.reportMaxAttempts,
            windowMs: this.reportWindowMs,
            actionLabel: "report",
            exceededCode: "REVIEW_REPORT_RATE_LIMITED",
            exceededMessage:
                "Review report limit exceeded. Please try again later",
            now,
        });
    }

    private async consumeScopedAttempt(params: {
        userId: string;
        key: string;
        maxAttempts: number;
        windowMs: number;
        actionLabel: string;
        exceededCode: string;
        exceededMessage: string;
        now: Date;
    }): Promise<void> {
        const normalizedUserId = params.userId.trim();
        if (!normalizedUserId) {
            throw new AppError(
                `Authentication required for review ${params.actionLabel} rate limiting`,
                401,
                "AUTHENTICATION_REQUIRED"
            );
        }

        if (!this.client.isReady) {
            this.logger?.error(
                `Review ${params.actionLabel} blocked: Redis rate limiter client not ready`,
                { userId: normalizedUserId }
            );
            throw new AppError(
                "Review rate-limiting service is temporarily unavailable. Please try again shortly",
                503,
                "RATE_LIMITER_UNAVAILABLE"
            );
        }

        const nowMs = params.now.getTime();
        const member = `${nowMs}:${crypto.randomUUID()}`;

        let rawResult: unknown;
        try {
            rawResult = await this.client.eval(SLIDING_WINDOW_RATE_LIMIT_LUA, {
                keys: [params.key],
                arguments: [
                    String(nowMs),
                    String(params.windowMs),
                    String(params.maxAttempts),
                    member,
                ],
            });
        } catch (error: unknown) {
            this.logger?.error(
                `Review ${params.actionLabel} blocked: Redis rate-limit evaluation error`,
                {
                    userId: normalizedUserId,
                    errorName:
                        error instanceof Error ? error.name : "UNKNOWN_ERROR",
                }
            );
            throw new AppError(
                "Review rate-limiting service is temporarily unavailable. Please try again shortly",
                503,
                "RATE_LIMITER_UNAVAILABLE"
            );
        }

        const allowed = Array.isArray(rawResult) ? Number(rawResult[0]) : 0;
        if (allowed !== 1) {
            throw new AppError(params.exceededMessage, 429, params.exceededCode);
        }
    }
}
