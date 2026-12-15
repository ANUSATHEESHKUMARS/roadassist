import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import {
    ADMIN_APPLICATION_HISTORY_DEFAULT_LIMIT,
    ADMIN_APPLICATION_HISTORY_DEFAULT_PAGE,
    ADMIN_APPLICATION_HISTORY_MAX_LIMIT,
} from "../../constants/adminApplicationConfig.ts";
import type { AdminSubscriptionPaymentHistoryResponseDTO } from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type { IGetAdminSubscriptionPaymentsUseCase } from "../../interfaces/adminSubscription/IAdminSubscriptionUseCases.ts";
import { AdminSubscriptionMapper } from "../../mappers/AdminSubscriptionMapper.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

function parsePositiveInt(raw: unknown, fallback: number, max: number): number {
    if (raw === undefined || raw === null || raw === "") {
        return fallback;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 1) {
        return fallback;
    }
    return Math.min(Math.floor(parsed), max);
}

export class GetAdminSubscriptionPaymentsUseCase
    implements IGetAdminSubscriptionPaymentsUseCase
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository
    ) {}

    async execute(
        rawUserId: string,
        rawPage: unknown,
        rawLimit: unknown
    ): Promise<AdminSubscriptionPaymentHistoryResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );

        const user = await this.userRepository.findById(userId);
        if (!user) {
            throw new NotfoundError("User account not found", "USER_NOT_FOUND");
        }

        const page = parsePositiveInt(
            rawPage,
            ADMIN_APPLICATION_HISTORY_DEFAULT_PAGE,
            1000
        );
        const limit = parsePositiveInt(
            rawLimit,
            ADMIN_APPLICATION_HISTORY_DEFAULT_LIMIT,
            ADMIN_APPLICATION_HISTORY_MAX_LIMIT
        );

        const result = await this.paymentRepository.findHistoryByUserId(
            userId,
            page,
            limit
        );
        const totalPages = Math.max(1, Math.ceil(result.total / limit));

        return {
            payments: result.payments.map((p) =>
                AdminSubscriptionMapper.toPaymentRecordDto(p)
            ),
            pagination: {
                page,
                limit,
                total: result.total,
                totalPages,
            },
        };
    }
}

