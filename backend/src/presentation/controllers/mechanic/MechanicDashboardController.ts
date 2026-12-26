import type { Request, Response } from "express";
import type { MechanicRevenueRange } from "../../../application/dtos/mechanic/MechanicDashboardDto.ts";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type { IGetMechanicDashboardUseCase } from "../../../application/interfaces/mechanic/IGetMechanicDashboardUseCase.ts";
import { BadRequest } from "../../../shared/errors/BadRequestError.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";

const VALID_REVENUE_RANGES = new Set<MechanicRevenueRange>(["7d", "30d", "6m"]);

function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

function parseRevenueRangeQuery(rawRange: unknown): MechanicRevenueRange {
    if (rawRange === undefined) {
        return "6m";
    }
    if (typeof rawRange !== "string") {
        throw new BadRequest(
            "Invalid range parameter. Supported values: 7d, 30d, 6m",
            "INVALID_DASHBOARD_RANGE"
        );
    }

    const normalized = rawRange.trim().toLowerCase();
    if (normalized === "") {
        return "6m";
    }

    if (!VALID_REVENUE_RANGES.has(normalized as MechanicRevenueRange)) {
        throw new BadRequest(
            "Invalid range parameter. Supported values: 7d, 30d, 6m",
            "INVALID_DASHBOARD_RANGE"
        );
    }

    return normalized as MechanicRevenueRange;
}

export class MechanicDashboardController {
    constructor(
        private readonly getMechanicDashboardUseCase: IGetMechanicDashboardUseCase
    ) {}

    getDashboard = async (req: Request, res: Response): Promise<void> => {
        const mechanicId = req.user?.userId;
        if (!mechanicId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const range = parseRevenueRangeQuery(req.query?.range);
        const data = await this.getMechanicDashboardUseCase.execute(
            mechanicId,
            range
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Mechanic dashboard retrieved successfully",
            data,
        });
    };
}

