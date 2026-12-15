import type {
    AppendAiConversationTurnsParams,
    IAiConversationStore,
    StoredAiConversation,
} from "../../application/contracts/IAiConversationStore.ts";
import type { ILogger } from "../../application/contracts/ILogger.ts";
import type { ConversationMessageDTO } from "../../application/dtos/ai/VehicleAssistantDto.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import redisClient from "../redis.ts";

export interface RedisConversationClient {
    readonly isReady: boolean;
    get(key: string): Promise<string | null>;
    eval(
        script: string,
        options: { keys: string[]; arguments: string[] }
    ): Promise<unknown>;
}

const APPEND_CONVERSATION_LUA = `
local key = KEYS[1]
local conversationId = ARGV[1]
local userId = ARGV[2]
local vehicleId = ARGV[3]
local newMessagesJson = ARGV[4]
local maxMessages = tonumber(ARGV[5])
local ttlSeconds = tonumber(ARGV[6])
local updatedAt = ARGV[7]

local existingRaw = redis.call("GET", key)
local messages = {}

if existingRaw then
    local existing = cjson.decode(existingRaw)
    if existing.userId ~= userId then
        return "__USER_MISMATCH__"
    end
    if existing.vehicleId ~= vehicleId then
        return "__VEHICLE_MISMATCH__"
    end
    if type(existing.messages) == "table" then
        messages = existing.messages
    end
end

local incoming = cjson.decode(newMessagesJson)
for i = 1, #incoming do
    table.insert(messages, incoming[i])
end

while #messages > maxMessages do
    table.remove(messages, 1)
end

local updatedPayload = cjson.encode({
    conversationId = conversationId,
    userId = userId,
    vehicleId = vehicleId,
    messages = messages,
    updatedAt = updatedAt
})

redis.call("SET", key, updatedPayload, "EX", ttlSeconds)
return updatedPayload
`;

export function buildAiConversationRedisKey(
    userId: string,
    conversationId: string
): string {
    return `ai-assistant:conv:${userId.trim()}:${conversationId.trim()}`;
}

export class RedisAiConversationStore implements IAiConversationStore {
    constructor(
        private readonly client: RedisConversationClient = redisClient,
        private readonly logger?: ILogger
    ) {}

    async getConversation(
        userId: string,
        conversationId: string
    ): Promise<StoredAiConversation | null> {
        if (!this.client.isReady) {
            this.logger?.error("AI conversation fetch failed: Redis client not ready", {
                userId,
            });
            throw new AppError(
                "Conversation memory service is temporarily unavailable.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        const key = buildAiConversationRedisKey(userId, conversationId);
        let raw: string | null;
        try {
            raw = await this.client.get(key);
        } catch (error: unknown) {
            this.logger?.error("AI conversation fetch failed: Redis read error", {
                userId,
                errorName: error instanceof Error ? error.name : "UNKNOWN_ERROR",
            });
            throw new AppError(
                "Conversation memory service is temporarily unavailable.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        if (!raw) {
            return null;
        }

        return this.parseStoredConversation(raw, userId);
    }

    async appendTurns(
        params: AppendAiConversationTurnsParams
    ): Promise<StoredAiConversation> {
        if (!this.client.isReady) {
            this.logger?.error("AI conversation update failed: Redis client not ready", {
                userId: params.userId,
            });
            throw new AppError(
                "Conversation memory service is temporarily unavailable.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        const key = buildAiConversationRedisKey(
            params.userId,
            params.conversationId
        );

        let rawResult: unknown;
        try {
            rawResult = await this.client.eval(APPEND_CONVERSATION_LUA, {
                keys: [key],
                arguments: [
                    params.conversationId,
                    params.userId,
                    params.vehicleId,
                    JSON.stringify(params.newMessages),
                    String(params.maxMessages),
                    String(params.ttlSeconds),
                    params.now.toISOString(),
                ],
            });
        } catch (error: unknown) {
            this.logger?.error("AI conversation update failed: Redis eval error", {
                userId: params.userId,
                errorName: error instanceof Error ? error.name : "UNKNOWN_ERROR",
            });
            throw new AppError(
                "Conversation memory service is temporarily unavailable.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        if (rawResult === "__USER_MISMATCH__") {
            throw new AppError(
                "You do not have access to this conversation.",
                403,
                "CONVERSATION_ACCESS_DENIED"
            );
        }

        if (rawResult === "__VEHICLE_MISMATCH__") {
            throw new AppError(
                "This conversation is linked to a different vehicle. Start a new conversation for the selected vehicle.",
                409,
                "CONVERSATION_VEHICLE_MISMATCH"
            );
        }

        if (typeof rawResult !== "string") {
            throw new AppError(
                "Conversation memory update returned an invalid result.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        return this.parseStoredConversation(rawResult, params.userId);
    }

    private parseStoredConversation(
        raw: string,
        expectedUserId: string
    ): StoredAiConversation {
        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch {
            throw new AppError(
                "Stored conversation data is corrupted.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new AppError(
                "Stored conversation data is invalid.",
                503,
                "AI_CONVERSATION_STORE_UNAVAILABLE"
            );
        }

        const record = parsed as Record<string, unknown>;
        if (record.userId !== expectedUserId) {
            throw new AppError(
                "You do not have access to this conversation.",
                403,
                "CONVERSATION_ACCESS_DENIED"
            );
        }

        const messages: ConversationMessageDTO[] = [];
        if (Array.isArray(record.messages)) {
            for (const entry of record.messages) {
                if (
                    entry &&
                    typeof entry === "object" &&
                    !Array.isArray(entry) &&
                    ((entry as Record<string, unknown>).role === "user" ||
                        (entry as Record<string, unknown>).role === "assistant") &&
                    typeof (entry as Record<string, unknown>).content === "string"
                ) {
                    messages.push({
                        role: (entry as Record<string, unknown>).role as
                            | "user"
                            | "assistant",
                        content: String((entry as Record<string, unknown>).content),
                    });
                }
            }
        }

        return {
            conversationId: String(record.conversationId ?? ""),
            userId: expectedUserId,
            vehicleId: String(record.vehicleId ?? ""),
            messages,
            updatedAt: String(record.updatedAt ?? ""),
        };
    }
}

