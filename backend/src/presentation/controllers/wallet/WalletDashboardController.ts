import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    PaginatedWalletTransactionsDto,
    WalletDashboardResponseDto,
    WalletTransactionsQueryDto,
} from "../../../application/dtos/wallet/WalletDtos.js";
import type {
    IGetAdminCommissionDashboardUseCase,
    IGetMechanicWalletDashboardUseCase,
    IGetSuperAdminRevenueDashboardUseCase,
} from "../../../application/interfaces/wallet/IWalletDashboardUseCases.js";
import { WalletQueryValidator } from "../../../application/validators/WalletQueryValidator.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

function extractQueryRecord(
    query: Request["query"]
): WalletTransactionsQueryDto {
    const raw: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(query)) {
        raw[key] = Array.isArray(value) ? value[0] : value;
    }
    return WalletQueryValidator.parseRawQuery(raw);
}

export class WalletDashboardController {
    constructor(
        private readonly getMechanicWalletDashboardUseCase: IGetMechanicWalletDashboardUseCase,
        private readonly getAdminCommissionDashboardUseCase: IGetAdminCommissionDashboardUseCase,
        private readonly getSuperAdminRevenueDashboardUseCase: IGetSuperAdminRevenueDashboardUseCase
    ) {}

    private requireUserId(req: Request): string {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }
        return userId;
    }

    getMechanicWallet = async (req: Request, res: Response): Promise<void> => {
        const mechanicId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data = await this.getMechanicWalletDashboardUseCase.getDashboard(
            mechanicId,
            query
        );
        const response: CommonResponse<WalletDashboardResponseDto> = {
            success: true,
            message: "Mechanic wallet retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getMechanicTransactions = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data =
            await this.getMechanicWalletDashboardUseCase.getTransactions(
                mechanicId,
                query
            );
        const response: CommonResponse<PaginatedWalletTransactionsDto> = {
            success: true,
            message: "Mechanic wallet transactions retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getAdminCommissionWallet = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data = await this.getAdminCommissionDashboardUseCase.getDashboard(
            adminId,
            query
        );
        const response: CommonResponse<WalletDashboardResponseDto> = {
            success: true,
            message: "Admin commission wallet retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getAdminCommissionTransactions = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data =
            await this.getAdminCommissionDashboardUseCase.getTransactions(
                adminId,
                query
            );
        const response: CommonResponse<PaginatedWalletTransactionsDto> = {
            success: true,
            message: "Admin commission transactions retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getSuperAdminRevenueWallet = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const superAdminId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data =
            await this.getSuperAdminRevenueDashboardUseCase.getDashboard(
                superAdminId,
                query
            );
        const response: CommonResponse<WalletDashboardResponseDto> = {
            success: true,
            message: "Platform revenue wallet retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getSuperAdminRevenueTransactions = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const superAdminId = this.requireUserId(req);
        const query = extractQueryRecord(req.query);
        const data =
            await this.getSuperAdminRevenueDashboardUseCase.getTransactions(
                superAdminId,
                query
            );
        const response: CommonResponse<PaginatedWalletTransactionsDto> = {
            success: true,
            message: "Platform revenue transactions retrieved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

