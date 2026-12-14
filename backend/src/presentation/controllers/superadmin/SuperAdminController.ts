import { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import { IGetAdminsUseCase } from "../../../application/interfaces/superadmin/IGetAdminsUseCase.js";
import type {
    IGetSuperAdminAdminDetailsUseCase,
    IGetSuperAdminAdminPaymentsUseCase,
    IGetSuperAdminSubscriptionPaymentDetailsUseCase,
    IGetSuperAdminSubscriptionPaymentsUseCase,
    IGetSuperAdminSubscriptionStatsUseCase,
    IRestoreAdminUseCase,
    ISuspendAdminUseCase,
} from "../../../application/interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import { ISuperAdminController } from "../../interfaces/superAdmin/ISuperAdminController.js";

function parsePositiveQueryInt(value: unknown, fallback: number): number {
    const raw = Array.isArray(value) ? value[0] : value;
    if (typeof raw !== "string" || raw.trim() === "") {
        return fallback;
    }
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        return fallback;
    }
    return parsed;
}

function applyNoStoreCacheHeaders(res: Response): void {
    if (typeof res.setHeader !== "function") {
        return;
    }
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Content-Type-Options", "nosniff");
}

function extractRouteId(req: Request): string {
    return typeof req.params.id === "string" ? req.params.id : "";
}

export class SuperAdminController implements ISuperAdminController {
    constructor(
        private readonly getAdminUseCase: IGetAdminsUseCase,
        private readonly getAdminStatsUseCase?: IGetSuperAdminSubscriptionStatsUseCase,
        private readonly getAdminDetailsUseCase?: IGetSuperAdminAdminDetailsUseCase,
        private readonly getAdminPaymentsUseCase?: IGetSuperAdminAdminPaymentsUseCase,
        private readonly suspendAdminUseCase?: ISuspendAdminUseCase,
        private readonly restoreAdminUseCase?: IRestoreAdminUseCase,
        private readonly getSubscriptionPaymentsUseCase?: IGetSuperAdminSubscriptionPaymentsUseCase,
        private readonly getSubscriptionPaymentDetailsUseCase?: IGetSuperAdminSubscriptionPaymentDetailsUseCase
    ) {}

    getAdmins = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        applyNoStoreCacheHeaders(res);

        if (
            typeof this.getAdminUseCase.executeForSuperAdmin === "function" &&
            this.getAdminStatsUseCase !== undefined
        ) {
            const result = await this.getAdminUseCase.executeForSuperAdmin(
                req.user.userId,
                req.query
            );

            res.status(HttpStatusCode.OK).json({
                success: true,
                data: result.admins,
                pagination: result.pagination,
                stats: result.stats,
            });
            return;
        }

        const rawSearch = Array.isArray(req.query.search)
            ? req.query.search[0]
            : req.query.search;
        const search =
            typeof rawSearch === "string" && rawSearch.trim()
                ? rawSearch.trim()
                : undefined;

        const page = parsePositiveQueryInt(req.query.page, 1);
        const limit = Math.min(50, parsePositiveQueryInt(req.query.limit, 10));

        const result = await this.getAdminUseCase.execute(search, page, limit);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: result.admins,
            pagination: result.pagination,
            stats: result.stats,
        });
    };

    getAdminStats = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.getAdminStatsUseCase) {
            throw new Error("SuperAdmin getAdminStatsUseCase is not configured");
        }

        const stats = await this.getAdminStatsUseCase.execute(req.user.userId);
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: stats,
        });
    };

    getAdminDetails = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.getAdminDetailsUseCase) {
            throw new Error(
                "SuperAdmin getAdminDetailsUseCase is not configured"
            );
        }

        const admin = await this.getAdminDetailsUseCase.execute(
            req.user.userId,
            extractRouteId(req)
        );
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: admin,
        });
    };

    getAdminPayments = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.getAdminPaymentsUseCase) {
            throw new Error(
                "SuperAdmin getAdminPaymentsUseCase is not configured"
            );
        }

        const result = await this.getAdminPaymentsUseCase.execute(
            req.user.userId,
            extractRouteId(req),
            req.query.page,
            req.query.limit
        );
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: result.payments,
            pagination: result.pagination,
        });
    };

    suspendAdmin = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.suspendAdminUseCase) {
            throw new Error("SuperAdmin suspendAdminUseCase is not configured");
        }

        const result = await this.suspendAdminUseCase.execute(
            req.user.userId,
            extractRouteId(req),
            req.body
        );
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin access suspended successfully",
            data: result,
        });
    };

    restoreAdmin = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.restoreAdminUseCase) {
            throw new Error("SuperAdmin restoreAdminUseCase is not configured");
        }

        const result = await this.restoreAdminUseCase.execute(
            req.user.userId,
            extractRouteId(req),
            req.body
        );
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin access restored successfully",
            data: result,
        });
    };

    getSubscriptionPayments = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.getSubscriptionPaymentsUseCase) {
            throw new Error(
                "SuperAdmin getSubscriptionPaymentsUseCase is not configured"
            );
        }

        const result = await this.getSubscriptionPaymentsUseCase.execute(
            req.user.userId,
            req.query
        );
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: result.payments,
            pagination: result.pagination,
        });
    };

    getSubscriptionPaymentDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }
        if (!this.getSubscriptionPaymentDetailsUseCase) {
            throw new Error(
                "SuperAdmin getSubscriptionPaymentDetailsUseCase is not configured"
            );
        }

        const payment = await this.getSubscriptionPaymentDetailsUseCase.execute(
            req.user.userId,
            extractRouteId(req)
        );
        applyNoStoreCacheHeaders(res);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: payment,
        });
    };
}
