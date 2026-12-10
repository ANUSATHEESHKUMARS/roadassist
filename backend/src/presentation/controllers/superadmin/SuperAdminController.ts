import { Request, Response } from "express";
import { IGetAdminsUseCase } from "../../../application/interfaces/superadmin/IGetAdminsUseCase.js";
import { ISuperAdminController } from "../../interfaces/superAdmin/ISuperAdminController.js";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";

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

export class SuperAdminController implements ISuperAdminController {
    constructor(private readonly getAdminUseCase: IGetAdminsUseCase) {}

    getAdmins = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const rawSearch = Array.isArray(req.query.search)
            ? req.query.search[0]
            : req.query.search;
        const search =
            typeof rawSearch === "string" && rawSearch.trim() !== ""
                ? rawSearch.trim()
                : undefined;
        const page = parsePositiveQueryInt(req.query.page, 1);
        const limit = parsePositiveQueryInt(req.query.limit, 10);

        const result = await this.getAdminUseCase.execute(search, page, limit);

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: result.admins,
            pagination: result.pagination,
            stats: result.stats,
        });
    };
}