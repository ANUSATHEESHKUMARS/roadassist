import type { User } from "../../../domain/User/entities/User.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IMechanicBankAccountRepository } from "../../../domain/repositories/IMechanicBankAccountRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type {
    AdminBankListQueryDto,
    AdminBankSubmissionDetailDto,
    BankVerificationHistoryItemDto,
    PaginatedAdminBankSubmissionsDto,
} from "../../dtos/mechanic/MechanicBankDtos.js";
import type {
    IApproveMechanicBankDetailsUseCase,
    IGetAdminBankSubmissionDetailsUseCase,
    IGetAdminBankSubmissionsUseCase,
    IGetMechanicBankVerificationHistoryUseCase,
    IRejectMechanicBankDetailsUseCase,
    IRequestMechanicBankCorrectionsUseCase,
} from "../../interfaces/mechanic/IMechanicBankUseCases.js";
import { MechanicBankAccountMapper } from "../../mappers/MechanicBankAccountMapper.js";
import {
    normalizeBankStatusFilter,
    validateAdminDecisionReason,
} from "../../validators/MechanicBankValidator.js";

async function executeAdminReviewTransition(params: {
    bankAccountRepository: IMechanicBankAccountRepository;
    userRepository: IUserRepository;
    bankAccountId: string;
    adminId: string;
    targetStatus: "approved" | "rejected" | "changes_requested";
    reason?: string;
    clearRejectionReason?: boolean;
}): Promise<AdminBankSubmissionDetailDto> {
    const existing = await params.bankAccountRepository.findById(
        params.bankAccountId
    );
    if (!existing) {
        throw new NotfoundError("Mechanic bank submission not found");
    }

    if (params.targetStatus === "approved" && existing.status === "approved") {
        throw new BadRequest("Bank submission is already approved");
    }

    const now = new Date();
    const updated = await params.bankAccountRepository.updateReviewDecision({
        bankAccountId: params.bankAccountId,
        status: params.targetStatus,
        reviewedBy: params.adminId,
        reviewedAt: now,
        ...(params.reason !== undefined ? { rejectionReason: params.reason } : {}),
        ...(params.clearRejectionReason !== undefined
            ? { clearRejectionReason: params.clearRejectionReason }
            : {}),
        historyEntry: {
            mechanicId: existing.mechanicId,
            adminId: params.adminId,
            previousStatus: existing.status,
            newStatus: params.targetStatus,
            timestamp: now,
            ...(params.reason !== undefined ? { reason: params.reason } : {}),
        },
    });

    if (!updated) {
        throw new NotfoundError("Mechanic bank submission not found");
    }

    const mechanic = await params.userRepository.findById(updated.mechanicId);
    return MechanicBankAccountMapper.toAdminDetailDto(updated, mechanic);
}

export class GetAdminBankSubmissionsUseCase
    implements IGetAdminBankSubmissionsUseCase
{
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        query: AdminBankListQueryDto
    ): Promise<PaginatedAdminBankSubmissionsDto> {
        const page =
            typeof query.page === "number" && query.page >= 1
                ? Math.floor(query.page)
                : 1;
        const limit =
            typeof query.limit === "number" && query.limit >= 1
                ? Math.min(50, Math.floor(query.limit))
                : 10;
        const status = normalizeBankStatusFilter(query.status);
        const search =
            typeof query.search === "string" && query.search.trim() !== ""
                ? query.search.trim()
                : undefined;

        const matchedMechanicIds = search
            ? await this.userRepository.findIdsByNameSearch(search)
            : undefined;

        const result = await this.bankAccountRepository.findAdminSubmissions({
            page,
            limit,
            ...(status !== undefined ? { status } : {}),
            ...(search !== undefined ? { search } : {}),
            ...(matchedMechanicIds !== undefined ? { matchedMechanicIds } : {}),
        });

        const uniqueMechanicIds = Array.from(
            new Set(result.items.map((item) => item.mechanicId))
        );
        const mechanics =
            uniqueMechanicIds.length > 0
                ? await this.userRepository.findByIds(uniqueMechanicIds)
                : [];
        const mechanicMap = new Map<string, User>();
        for (const mechanic of mechanics) {
            if (mechanic.userId) {
                mechanicMap.set(mechanic.userId, mechanic);
            }
        }

        const totalPages = Math.max(1, Math.ceil(result.total / result.limit));

        return {
            items: result.items.map((account) =>
                MechanicBankAccountMapper.toAdminListItemDto(
                    account,
                    mechanicMap.get(account.mechanicId) ?? null
                )
            ),
            total: result.total,
            page: result.page,
            limit: result.limit,
            totalPages,
        };
    }
}

export class GetAdminBankSubmissionDetailsUseCase
    implements IGetAdminBankSubmissionDetailsUseCase
{
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        bankAccountId: string
    ): Promise<AdminBankSubmissionDetailDto> {
        const account = await this.bankAccountRepository.findById(bankAccountId);
        if (!account) {
            throw new NotfoundError("Mechanic bank submission not found");
        }
        const mechanic = await this.userRepository.findById(account.mechanicId);
        return MechanicBankAccountMapper.toAdminDetailDto(account, mechanic);
    }
}

export class ApproveMechanicBankDetailsUseCase
    implements IApproveMechanicBankDetailsUseCase
{
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        bankAccountId: string,
        adminId: string,
        note?: string
    ): Promise<AdminBankSubmissionDetailDto> {
        const trimmedNote =
            typeof note === "string" && note.trim() !== ""
                ? note.trim()
                : "Approved after internal RoadAssist format and consistency review";

        return executeAdminReviewTransition({
            bankAccountRepository: this.bankAccountRepository,
            userRepository: this.userRepository,
            bankAccountId,
            adminId,
            targetStatus: "approved",
            clearRejectionReason: true,
            reason: trimmedNote,
        });
    }
}

export class RejectMechanicBankDetailsUseCase
    implements IRejectMechanicBankDetailsUseCase
{
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        bankAccountId: string,
        adminId: string,
        reason: string
    ): Promise<AdminBankSubmissionDetailDto> {
        const validatedReason = validateAdminDecisionReason(reason, "reject");
        return executeAdminReviewTransition({
            bankAccountRepository: this.bankAccountRepository,
            userRepository: this.userRepository,
            bankAccountId,
            adminId,
            targetStatus: "rejected",
            reason: validatedReason,
        });
    }
}

export class RequestMechanicBankCorrectionsUseCase
    implements IRequestMechanicBankCorrectionsUseCase
{
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(
        bankAccountId: string,
        adminId: string,
        reason: string
    ): Promise<AdminBankSubmissionDetailDto> {
        const validatedReason = validateAdminDecisionReason(
            reason,
            "request corrections for"
        );
        return executeAdminReviewTransition({
            bankAccountRepository: this.bankAccountRepository,
            userRepository: this.userRepository,
            bankAccountId,
            adminId,
            targetStatus: "changes_requested",
            reason: validatedReason,
        });
    }
}

export class GetMechanicBankVerificationHistoryUseCase
    implements IGetMechanicBankVerificationHistoryUseCase
{
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository
    ) {}

    async execute(
        bankAccountId: string
    ): Promise<BankVerificationHistoryItemDto[]> {
        const account = await this.bankAccountRepository.findById(bankAccountId);
        if (!account) {
            throw new NotfoundError("Mechanic bank submission not found");
        }
        return MechanicBankAccountMapper.toHistoryDtos(
            account.verificationHistory
        );
    }
}

