import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type { IGetUserDashboardUseCase } from "../../../application/interfaces/user/IGetUserDashboardUseCase.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";

function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

export class UserDashboardController {
    constructor(
        private readonly getUserDashboardUseCase: IGetUserDashboardUseCase
    ) {}

    getDashboard = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.getUserDashboardUseCase.execute(userId);

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "User dashboard retrieved successfully",
            data,
        });
    };
}

