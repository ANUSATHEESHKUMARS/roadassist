import crypto from "node:crypto";
import type { IMechanicCategoryRepository } from "../../../domain/repositories/admin/IMechanicCategoryRepository.js";
import type { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import type { MechanicCategory } from "../../../domain/User/entities/MechanicCategory.js";
import type { Vehicle } from "../../../domain/vehilce/Vehilce.ts";
import { AppError } from "../../../shared/errors/AppError.ts";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import {
    resolveAiConversationConfig,
    type AiConversationConfig,
} from "../../constants/aiConfig.ts";
import type { IAiAssistantRateLimiter } from "../../contracts/IAiAssistantRateLimiter.ts";
import type { IAiConversationStore } from "../../contracts/IAiConversationStore.ts";
import type { ILogger } from "../../contracts/ILogger.ts";
import type { IVehicleAssistantService } from "../../contracts/IVehicleAssistantService.ts";
import type {
    ConversationMessageDTO,
    ServiceCategoryContextDTO,
    VehicleAnalysisInput,
    VehicleAnalysisResult,
    VehicleAssistantResponseDTO,
    VehicleContextDTO,
} from "../../dtos/ai/VehicleAssistantDto.ts";
import type { IAnalyzeVehicleProblemUseCase } from "../../interfaces/ai/IVehicleAssistantUseCases.ts";
import {
    VehicleSafetyRuleEvaluator,
    type SafetyEvaluationResult,
} from "../../services/VehicleSafetyRuleEvaluator.ts";
import { VehicleAssistantValidator } from "../../validators/VehicleAssistantValidator.ts";

const USER_OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const ASSISTANT_DISCLAIMER =
    "Informational vehicle guidance only — not a confirmed mechanical diagnosis. Keyword safety rules cannot detect every hazard. Always prioritize human safety and confirm any booking or emergency request directly.";

export class AnalyzeVehicleProblemUseCase
    implements IAnalyzeVehicleProblemUseCase
{
    private readonly convConfig: AiConversationConfig;

    constructor(
        private readonly vehicleRepository: IVehicleRepository,
        private readonly mechanicCategoryRepository: IMechanicCategoryRepository,
        private readonly assistantService: IVehicleAssistantService,
        private readonly conversationStore: IAiConversationStore,
        private readonly rateLimiter: IAiAssistantRateLimiter,
        private readonly safetyEvaluator: VehicleSafetyRuleEvaluator = new VehicleSafetyRuleEvaluator(),
        private readonly logger?: ILogger,
        conversationConfig?: AiConversationConfig,
        private readonly clock: () => Date = () => new Date(),
        private readonly idGenerator: () => string = () => crypto.randomUUID()
    ) {
        this.convConfig = conversationConfig ?? resolveAiConversationConfig();
    }

    async execute(
        rawUserId: string,
        rawInput: unknown
    ): Promise<VehicleAssistantResponseDTO> {
        const userId = rawUserId?.trim();
        if (!userId || !USER_OBJECT_ID_REGEX.test(userId)) {
            throw new UnauthorizedError(
                "Authentication required.",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const input = VehicleAssistantValidator.validateInput(
            rawInput,
            this.convConfig.maxUserMessageLength
        );
        const now = this.clock();

        // 1. Retrieve selected vehicle and verify strict ownership first
        const vehicle = await this.vehicleRepository.findById(input.vehicleId);
        if (!vehicle) {
            throw new NotfoundError(
                "Selected vehicle was not found.",
                "VEHICLE_NOT_FOUND"
            );
        }
        if (vehicle.userId !== userId) {
            throw new ForbiddenError(
                "You do not have permission to access this vehicle.",
                "VEHICLE_ACCESS_DENIED"
            );
        }

        // 2. Evaluate baseline current-message safety first (independent of Gemini/Redis)
        const currentMessageSafety = this.safetyEvaluator.evaluate(input.message);

        // 3. Retrieve conversation history if continuing an active conversation
        let history: ConversationMessageDTO[] = [];
        let conversationId = input.conversationId ?? this.idGenerator();
        let conversationStoreReadFailed = false;

        if (input.conversationId) {
            try {
                const stored = await this.conversationStore.getConversation(
                    userId,
                    input.conversationId
                );
                if (!stored) {
                    throw new AppError(
                        "This AI conversation has expired or does not exist. Please start a new conversation.",
                        410,
                        "CONVERSATION_EXPIRED"
                    );
                }
                if (stored.vehicleId !== input.vehicleId) {
                    throw new AppError(
                        "This conversation belongs to a different vehicle. Please start a new conversation for the selected vehicle.",
                        409,
                        "CONVERSATION_VEHICLE_MISMATCH"
                    );
                }
                history = stored.messages.slice(-this.convConfig.maxMessages);
            } catch (error: unknown) {
                if (
                    error instanceof AppError &&
                    error.statusCode === 503 &&
                    this.shouldUseSafetyFallback(currentMessageSafety)
                ) {
                    conversationStoreReadFailed = true;
                    conversationId = this.idGenerator();
                    this.logger?.error(
                        "Returning critical safety fallback because conversation store is unavailable",
                        { userId }
                    );
                } else {
                    throw error;
                }
            }
        }

        const safetyEval =
            history.length > 0
                ? this.safetyEvaluator.evaluate(input.message, history)
                : currentMessageSafety;

        // If Redis conversation store was already unavailable on a critical prompt, return immediate fallback
        if (conversationStoreReadFailed) {
            const fallbackResult = this.safetyEvaluator.buildCriticalFallbackResult(
                safetyEval,
                []
            );
            return {
                conversationId,
                disclaimer: ASSISTANT_DISCLAIMER,
                fallbackUsed: true,
                conversationSaved: false,
                safetyAlert: safetyEval.safetyAlert,
                ...fallbackResult,
            };
        }

        // 4. Enforce AI rate limiting (preserve critical safety fallback if quota/limiter blocks)
        try {
            await this.rateLimiter.consumeAttempt(userId, now);
        } catch (error: unknown) {
            if (this.shouldUseSafetyFallback(safetyEval)) {
                this.logger?.error(
                    "Returning deterministic safety fallback because rate limiter blocked critical prompt",
                    {
                        userId,
                        errorCode:
                            error instanceof AppError ? error.code : "UNKNOWN",
                    }
                );
                const fallbackResult =
                    this.safetyEvaluator.buildCriticalFallbackResult(
                        safetyEval,
                        []
                    );
                return {
                    conversationId,
                    disclaimer: ASSISTANT_DISCLAIMER,
                    fallbackUsed: true,
                    conversationSaved: false,
                    safetyAlert: safetyEval.safetyAlert,
                    ...fallbackResult,
                };
            }
            throw error;
        }

        // 5. Retrieve active categories from MongoDB cleanly
        const activeCategories =
            await this.mechanicCategoryRepository.findAll(false);

        const vehicleContext = this.toSanitizedVehicleContext(vehicle);
        const categoryContexts = this.toBoundedCategoryContexts(activeCategories);

        const analysisInput: VehicleAnalysisInput = {
            message: input.message,
            vehicle: vehicleContext,
            categories: categoryContexts,
            history,
            safetyGuidance: safetyEval.safetyGuidance,
        };

        // 6. Generate & validate AI guidance (with deterministic critical fallback)
        let finalAnalysis: VehicleAnalysisResult;
        let finalSafetyAlert = safetyEval.safetyAlert;
        let fallbackUsed = false;

        try {
            const rawAiResult =
                await this.assistantService.analyzeVehicleProblem(analysisInput);
            const enforced = this.safetyEvaluator.enforceFinalResult(
                rawAiResult,
                activeCategories,
                safetyEval
            );
            finalAnalysis = enforced.result;
            finalSafetyAlert = enforced.safetyAlert;
        } catch (error: unknown) {
            if (this.shouldUseSafetyFallback(safetyEval)) {
                fallbackUsed = true;
                this.logger?.error(
                    "Using deterministic critical safety fallback after Gemini failure",
                    {
                        userId,
                        errorCode:
                            error instanceof AppError ? error.code : "UNKNOWN",
                    }
                );
                finalAnalysis = this.safetyEvaluator.buildCriticalFallbackResult(
                    safetyEval,
                    activeCategories
                );
            } else {
                throw error;
            }
        }

        // 7. Persist bounded conversation turns in Redis
        let conversationSaved = false;
        try {
            await this.conversationStore.appendTurns({
                userId,
                conversationId,
                vehicleId: input.vehicleId,
                newMessages: [
                    { role: "user", content: input.message },
                    { role: "assistant", content: finalAnalysis.message },
                ],
                maxMessages: this.convConfig.maxMessages,
                ttlSeconds: this.convConfig.ttlSeconds,
                now,
            });
            conversationSaved = true;
        } catch (error: unknown) {
            if (this.shouldUseSafetyFallback(safetyEval)) {
                this.logger?.error(
                    "Returned critical safety guidance without persisting Redis conversation turn",
                    {
                        userId,
                        errorCode:
                            error instanceof AppError ? error.code : "UNKNOWN",
                    }
                );
            } else {
                throw error;
            }
        }

        return {
            conversationId,
            disclaimer: ASSISTANT_DISCLAIMER,
            fallbackUsed,
            conversationSaved,
            safetyAlert: finalSafetyAlert,
            ...finalAnalysis,
        };
    }

    private shouldUseSafetyFallback(
        safetyEval: SafetyEvaluationResult
    ): boolean {
        return (
            safetyEval.safetyAlert.isCritical ||
            safetyEval.safetyAlert.requiresEmergencyAssistance
        );
    }

    private toSanitizedVehicleContext(vehicle: Vehicle): VehicleContextDTO {
        return {
            vehicleType: vehicle.vehicleType,
            brand: vehicle.brand,
            model: vehicle.model,
            year: vehicle.year,
            fuelType: vehicle.fuelType,
        };
    }

    private toBoundedCategoryContexts(
        categories: readonly MechanicCategory[]
    ): ServiceCategoryContextDTO[] {
        const bounded: ServiceCategoryContextDTO[] = [];

        for (const category of categories) {
            if (!category.id || !category.isActive) {
                continue;
            }

            const activeSubs = category.subcategories
                .filter((sub) => Boolean(sub.id) && sub.isActive)
                .slice(0, this.convConfig.maxSubcategoriesPerCategory)
                .map((sub) => {
                    const desc = this.truncateDescription(sub.description);
                    return {
                        id: sub.id!,
                        name: sub.name,
                        ...(desc !== undefined ? { description: desc } : {}),
                    };
                });

            const categoryDesc = this.truncateDescription(category.description);
            bounded.push({
                id: category.id,
                name: category.name,
                ...(categoryDesc !== undefined
                    ? { description: categoryDesc }
                    : {}),
                subcategories: activeSubs,
            });

            if (bounded.length >= this.convConfig.maxCategoriesInContext) {
                break;
            }
        }

        return bounded;
    }

    private truncateDescription(raw?: string): string | undefined {
        const trimmed = raw?.trim();
        if (!trimmed) {
            return undefined;
        }
        if (trimmed.length <= this.convConfig.maxDescriptionChars) {
            return trimmed;
        }
        return `${trimmed.slice(0, this.convConfig.maxDescriptionChars - 3)}...`;
    }
}
