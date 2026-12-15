import type { ConversationMessageDTO } from "../dtos/ai/VehicleAssistantDto.ts";

export interface StoredAiConversation {
    conversationId: string;
    userId: string;
    vehicleId: string;
    messages: ConversationMessageDTO[];
    updatedAt: string;
}

export interface AppendAiConversationTurnsParams {
    userId: string;
    conversationId: string;
    vehicleId: string;
    newMessages: ConversationMessageDTO[];
    maxMessages: number;
    ttlSeconds: number;
    now: Date;
}

export interface IAiConversationStore {
    getConversation(
        userId: string,
        conversationId: string
    ): Promise<StoredAiConversation | null>;

    appendTurns(
        params: AppendAiConversationTurnsParams
    ): Promise<StoredAiConversation>;
}

