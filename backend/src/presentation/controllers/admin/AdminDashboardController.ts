import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type { IGetAdminDashboardUseCase } from "../../../application/interfaces/admin/IGetAdminDashboardUseCase.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";

function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

export class AdminDashboardController {
    constructor(
        private readonly getAdminDashboardUseCase: IGetAdminDashboardUseCase
    ) {}

    getDashboard = async (req: Request, res: Response): Promise<void> => {
        const adminUserId = req.user?.userId;
        if (!adminUserId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.getAdminDashboardUseCase.execute(adminUserId);

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin dashboard retrieved successfully",
            data,
        });
    };
}

