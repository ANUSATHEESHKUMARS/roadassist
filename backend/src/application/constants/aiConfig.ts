export const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;
export const DEFAULT_GEMINI_MAX_OUTPUT_TOKENS = 1_024;

export const AI_CONVERSATION_TTL_SECONDS = 30 * 60;
export const AI_CONVERSATION_MAX_MESSAGES = 20;
export const AI_USER_MESSAGE_MAX_LENGTH = 1_000;

export const AI_RATE_LIMIT_MAX_REQUESTS = 15;
export const AI_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1_000;

export const AI_MAX_CATEGORIES_IN_CONTEXT = 30;
export const AI_MAX_SUBCATEGORIES_PER_CATEGORY = 20;
export const AI_DESCRIPTION_MAX_CHARS = 180;

export interface GeminiConfig {
    apiKey: string;
    model: string;
    timeoutMs: number;
    maxOutputTokens: number;
}

export interface AiRateLimitConfig {
    maxRequests: number;
    windowMs: number;
}

export interface AiConversationConfig {
    ttlSeconds: number;
    maxMessages: number;
    maxUserMessageLength: number;
    maxCategoriesInContext: number;
    maxSubcategoriesPerCategory: number;
    maxDescriptionChars: number;
}

function resolveBoundedPositiveInt(
    rawValue: string | undefined,
    fallback: number,
    min: number,
    max: number
): number {
    if (!rawValue) {
        return fallback;
    }
    const parsed = Number(rawValue.trim());
    if (!Number.isFinite(parsed)) {
        return fallback;
    }
    const floored = Math.floor(parsed);
    if (floored < min || floored > max) {
        return fallback;
    }
    return floored;
}

export function resolveGeminiConfig(): GeminiConfig {
    return {
        apiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
        model: process.env.GEMINI_MODEL?.trim() ?? "",
        timeoutMs: resolveBoundedPositiveInt(
            process.env.GEMINI_TIMEOUT_MS,
            DEFAULT_GEMINI_TIMEOUT_MS,
            2_000,
            60_000
        ),
        maxOutputTokens: resolveBoundedPositiveInt(
            process.env.GEMINI_MAX_OUTPUT_TOKENS,
            DEFAULT_GEMINI_MAX_OUTPUT_TOKENS,
            256,
            4_096
        ),
    };
}

export function resolveAiRateLimitConfig(): AiRateLimitConfig {
    return {
        maxRequests: resolveBoundedPositiveInt(
            process.env.AI_RATE_LIMIT_MAX_REQUESTS,
            AI_RATE_LIMIT_MAX_REQUESTS,
            1,
            200
        ),
        windowMs: resolveBoundedPositiveInt(
            process.env.AI_RATE_LIMIT_WINDOW_MS,
            AI_RATE_LIMIT_WINDOW_MS,
            60_000,
            24 * 60 * 60 * 1_000
        ),
    };
}

export function resolveAiConversationConfig(): AiConversationConfig {
    return {
        ttlSeconds: resolveBoundedPositiveInt(
            process.env.AI_CONVERSATION_TTL_SECONDS,
            AI_CONVERSATION_TTL_SECONDS,
            60,
            24 * 60 * 60
        ),
        maxMessages: resolveBoundedPositiveInt(
            process.env.AI_CONVERSATION_MAX_MESSAGES,
            AI_CONVERSATION_MAX_MESSAGES,
            2,
            50
        ),
        maxUserMessageLength: AI_USER_MESSAGE_MAX_LENGTH,
        maxCategoriesInContext: AI_MAX_CATEGORIES_IN_CONTEXT,
        maxSubcategoriesPerCategory: AI_MAX_SUBCATEGORIES_PER_CATEGORY,
        maxDescriptionChars: AI_DESCRIPTION_MAX_CHARS,
    };
}
