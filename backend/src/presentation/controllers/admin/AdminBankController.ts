import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    IApproveMechanicBankDetailsUseCase,
    IGetAdminBankSubmissionDetailsUseCase,
    IGetAdminBankSubmissionsUseCase,
    IGetMechanicBankVerificationHistoryUseCase,
    IRejectMechanicBankDetailsUseCase,
    IRequestMechanicBankCorrectionsUseCase,
} from "../../../application/interfaces/mechanic/IMechanicBankUseCases.js";
import type {
    AdminBankListQueryDto,
    AdminBankSubmissionDetailDto,
    BankVerificationHistoryItemDto,
    PaginatedAdminBankSubmissionsDto,
} from "../../../application/dtos/mechanic/MechanicBankDtos.js";
import type { BankVerificationStatus } from "../../../domain/User/entities/MechanicBankAccount.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

function extractSingleString(value: unknown): string | undefined {
    if (typeof value === "string") {
        return value;
    }
    if (Array.isArray(value) && typeof value[0] === "string") {
        return value[0];
    }
    return undefined;
}

export class AdminBankController {
    constructor(
        private readonly getAdminBankSubmissionsUseCase: IGetAdminBankSubmissionsUseCase,
        private readonly getAdminBankSubmissionDetailsUseCase: IGetAdminBankSubmissionDetailsUseCase,
        private readonly approveMechanicBankDetailsUseCase: IApproveMechanicBankDetailsUseCase,
        private readonly rejectMechanicBankDetailsUseCase: IRejectMechanicBankDetailsUseCase,
        private readonly requestMechanicBankCorrectionsUseCase: IRequestMechanicBankCorrectionsUseCase,
        private readonly getMechanicBankVerificationHistoryUseCase: IGetMechanicBankVerificationHistoryUseCase
    ) {}

    listSubmissions = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const rawPage = Number(extractSingleString(req.query.page));
        const rawLimit = Number(extractSingleString(req.query.limit));
        const rawStatus = extractSingleString(req.query.status);
        const rawSearch = extractSingleString(req.query.search);

        const query: AdminBankListQueryDto = {
            ...(Number.isFinite(rawPage) && rawPage > 0 ? { page: rawPage } : {}),
            ...(Number.isFinite(rawLimit) && rawLimit > 0
                ? { limit: rawLimit }
                : {}),
            ...(rawStatus !== undefined
                ? { status: rawStatus as BankVerificationStatus }
                : {}),
            ...(rawSearch !== undefined ? { search: rawSearch } : {}),
        };

        const data = await this.getAdminBankSubmissionsUseCase.execute(query);
        const response: CommonResponse<PaginatedAdminBankSubmissionsDto> = {
            success: true,
            message: "Mechanic bank verification submissions fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getSubmissionDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const bankAccountId = extractSingleString(req.params.bankAccountId) ?? "";
        const data =
            await this.getAdminBankSubmissionDetailsUseCase.execute(
                bankAccountId
            );

        const response: CommonResponse<AdminBankSubmissionDetailDto> = {
            success: true,
            message: "Mechanic bank submission details fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getVerificationHistory = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const bankAccountId = extractSingleString(req.params.bankAccountId) ?? "";
        const data =
            await this.getMechanicBankVerificationHistoryUseCase.execute(
                bankAccountId
            );

        const response: CommonResponse<BankVerificationHistoryItemDto[]> = {
            success: true,
            message: "Bank verification history retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    approveSubmission = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = req.user?.userId;
        if (!adminId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const bankAccountId = extractSingleString(req.params.bankAccountId) ?? "";
        const note =
            typeof req.body?.note === "string" ? req.body.note : undefined;

        const data = await this.approveMechanicBankDetailsUseCase.execute(
            bankAccountId,
            adminId,
            note
        );

        const response: CommonResponse<AdminBankSubmissionDetailDto> = {
            success: true,
            message: "Mechanic bank submission approved",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    rejectSubmission = async (req: Request, res: Response): Promise<void> => {
        const adminId = req.user?.userId;
        if (!adminId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const bankAccountId = extractSingleString(req.params.bankAccountId) ?? "";
        const reason =
            typeof req.body?.reason === "string" ? req.body.reason : "";

        const data = await this.rejectMechanicBankDetailsUseCase.execute(
            bankAccountId,
            adminId,
            reason
        );

        const response: CommonResponse<AdminBankSubmissionDetailDto> = {
            success: true,
            message: "Mechanic bank submission rejected",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    requestCorrections = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = req.user?.userId;
        if (!adminId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const bankAccountId = extractSingleString(req.params.bankAccountId) ?? "";
        const reason =
            typeof req.body?.reason === "string" ? req.body.reason : "";

        const data =
            await this.requestMechanicBankCorrectionsUseCase.execute(
                bankAccountId,
                adminId,
                reason
            );

        const response: CommonResponse<AdminBankSubmissionDetailDto> = {
            success: true,
            message: "Corrections requested for mechanic bank submission",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

