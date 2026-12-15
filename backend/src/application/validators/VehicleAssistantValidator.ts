import { Types } from "mongoose";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { AI_USER_MESSAGE_MAX_LENGTH } from "../constants/aiConfig.ts";
import type { AnalyzeVehicleProblemInputDTO } from "../dtos/ai/VehicleAssistantDto.ts";

const ALLOWED_INPUT_KEYS: ReadonlySet<string> = new Set([
    "vehicleId",
    "message",
    "conversationId",
]);

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sanitizeControlChars(value: string): string {
    let cleaned = "";
    for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        const isAllowedWhitespace = code === 9 || code === 10 || code === 13;
        const isControl = (code >= 0 && code <= 31) || code === 127;
        if (!isControl || isAllowedWhitespace) {
            cleaned += value[i];
        }
    }
    return cleaned.trim();
}

export class VehicleAssistantValidator {
    static validateInput(
        rawBody: unknown,
        maxMessageLength: number = AI_USER_MESSAGE_MAX_LENGTH
    ): AnalyzeVehicleProblemInputDTO {
        if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
            throw new BadRequest(
                "Request body must be a JSON object.",
                "INVALID_REQUEST_BODY"
            );
        }

        const body = rawBody as Record<string, unknown>;
        for (const key of Object.keys(body)) {
            if (!ALLOWED_INPUT_KEYS.has(key)) {
                throw new BadRequest(
                    `Unexpected field in vehicle assistant request: ${key}`,
                    "UNEXPECTED_REQUEST_FIELDS"
                );
            }
        }

        if (typeof body.vehicleId !== "string") {
            throw new BadRequest(
                "Please select one of your vehicles.",
                "INVALID_VEHICLE_ID"
            );
        }
        const vehicleId = body.vehicleId.trim();
        if (!vehicleId || !Types.ObjectId.isValid(vehicleId)) {
            throw new BadRequest(
                "Invalid vehicle ID format.",
                "INVALID_VEHICLE_ID"
            );
        }

        if (typeof body.message !== "string") {
            throw new BadRequest(
                "Please describe your vehicle problem.",
                "INVALID_MESSAGE"
            );
        }
        const message = sanitizeControlChars(body.message);
        if (!message) {
            throw new BadRequest(
                "Message cannot be empty.",
                "INVALID_MESSAGE"
            );
        }
        if (message.length > maxMessageLength) {
            throw new BadRequest(
                `Message is too long. Please keep your description under ${maxMessageLength} characters.`,
                "MESSAGE_TOO_LONG"
            );
        }

        let conversationId: string | undefined;
        if (body.conversationId !== undefined) {
            if (typeof body.conversationId !== "string") {
                throw new BadRequest(
                    "Invalid conversation ID format.",
                    "INVALID_CONVERSATION_ID"
                );
            }
            const trimmedConvId = body.conversationId.trim();
            if (!UUID_REGEX.test(trimmedConvId)) {
                throw new BadRequest(
                    "Invalid conversation ID format.",
                    "INVALID_CONVERSATION_ID"
                );
            }
            conversationId = trimmedConvId.toLowerCase();
        }

        return {
            vehicleId,
            message,
            ...(conversationId !== undefined ? { conversationId } : {}),
        };
    }
}

