import { AppError } from "../../shared/errors/AppError.ts";
import type {
    AssistantUrgency,
    ServiceRecommendationDTO,
    VehicleAnalysisResult,
} from "../dtos/ai/VehicleAssistantDto.ts";

const ALLOWED_TOP_LEVEL_KEYS: ReadonlySet<string> = new Set([
    "message",
    "possibleCauses",
    "followUpQuestions",
    "recommendations",
    "urgency",
    "safetyAdvice",
]);

const ALLOWED_RECOMMENDATION_KEYS: ReadonlySet<string> = new Set([
    "categoryId",
    "subcategoryId",
    "reason",
]);

const MAX_MESSAGE_LENGTH = 4_000;
const MAX_LIST_ITEMS = 8;
const MAX_QUESTIONS_ITEMS = 6;
const MAX_RECOMMENDATIONS_ITEMS = 5;
const MAX_LIST_ITEM_LENGTH = 500;
const MAX_REASON_LENGTH = 400;
const MAX_ID_LENGTH = 64;

export class GeminiResponseValidator {
    static parse(rawResponse: string): VehicleAnalysisResult {
        const trimmed = typeof rawResponse === "string" ? rawResponse.trim() : "";
        if (!trimmed) {
            throw new AppError(
                "AI service returned an empty response.",
                502,
                "AI_INVALID_RESPONSE"
            );
        }

        let data: unknown;
        try {
            data = JSON.parse(trimmed);
        } catch {
            throw new AppError(
                "AI service returned malformed JSON.",
                502,
                "AI_INVALID_RESPONSE"
            );
        }

        if (!this.isRecord(data)) {
            throw new AppError(
                "AI service returned an invalid response structure.",
                502,
                "AI_INVALID_RESPONSE"
            );
        }

        for (const key of Object.keys(data)) {
            if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
                throw new AppError(
                    "AI service response contained unexpected fields.",
                    502,
                    "AI_INVALID_RESPONSE"
                );
            }
        }

        const message = this.parseBoundedString(data.message, MAX_MESSAGE_LENGTH);
        const possibleCauses = this.parseBoundedStringArray(
            data.possibleCauses,
            MAX_LIST_ITEMS,
            MAX_LIST_ITEM_LENGTH
        );
        const followUpQuestions = this.parseBoundedStringArray(
            data.followUpQuestions,
            MAX_QUESTIONS_ITEMS,
            MAX_LIST_ITEM_LENGTH
        );
        const safetyAdvice = this.parseBoundedStringArray(
            data.safetyAdvice,
            MAX_LIST_ITEMS,
            MAX_LIST_ITEM_LENGTH
        );
        const urgency = this.parseUrgency(data.urgency);
        const recommendations = this.parseRecommendations(data.recommendations);

        if (
            !message ||
            !possibleCauses ||
            !followUpQuestions ||
            !safetyAdvice ||
            !urgency ||
            !recommendations
        ) {
            throw new AppError(
                "AI service response failed schema validation.",
                502,
                "AI_INVALID_RESPONSE"
            );
        }

        return {
            message,
            possibleCauses,
            followUpQuestions,
            recommendations,
            urgency,
            safetyAdvice,
        };
    }

    private static isRecord(
        value: unknown
    ): value is Record<string, unknown> {
        return (
            typeof value === "object" &&
            value !== null &&
            !Array.isArray(value)
        );
    }

    private static parseBoundedString(
        value: unknown,
        maxLength: number
    ): string | null {
        if (typeof value !== "string") {
            return null;
        }
        const trimmed = value.trim();
        if (!trimmed || trimmed.length > maxLength) {
            return null;
        }
        return trimmed;
    }

    private static parseBoundedStringArray(
        value: unknown,
        maxItems: number,
        maxItemLength: number
    ): string[] | null {
        if (!Array.isArray(value) || value.length > maxItems) {
            return null;
        }

        const normalized: string[] = [];
        for (const item of value) {
            const parsed = this.parseBoundedString(item, maxItemLength);
            if (!parsed) {
                return null;
            }
            normalized.push(parsed);
        }
        return normalized;
    }

    private static parseUrgency(value: unknown): AssistantUrgency | null {
        if (
            value === "low" ||
            value === "medium" ||
            value === "high" ||
            value === "critical"
        ) {
            return value;
        }
        return null;
    }

    private static parseRecommendations(
        value: unknown
    ): ServiceRecommendationDTO[] | null {
        if (!Array.isArray(value) || value.length > MAX_RECOMMENDATIONS_ITEMS) {
            return null;
        }

        const parsedList: ServiceRecommendationDTO[] = [];
        for (const item of value) {
            if (!this.isRecord(item)) {
                return null;
            }

            for (const key of Object.keys(item)) {
                if (!ALLOWED_RECOMMENDATION_KEYS.has(key)) {
                    return null;
                }
            }

            const categoryId = this.parseBoundedString(
                item.categoryId,
                MAX_ID_LENGTH
            );
            const reason = this.parseBoundedString(
                item.reason,
                MAX_REASON_LENGTH
            );
            if (!categoryId || !reason) {
                return null;
            }

            let subcategoryId: string | undefined;
            if (item.subcategoryId !== undefined) {
                const parsedSubId = this.parseBoundedString(
                    item.subcategoryId,
                    MAX_ID_LENGTH
                );
                if (!parsedSubId) {
                    return null;
                }
                subcategoryId = parsedSubId;
            }

            parsedList.push({
                categoryId,
                reason,
                ...(subcategoryId !== undefined ? { subcategoryId } : {}),
            });
        }

        return parsedList;
    }
}
