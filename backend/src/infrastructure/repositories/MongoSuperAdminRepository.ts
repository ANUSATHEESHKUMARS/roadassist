import { AdminUser } from "../../application/types/admin/AdminUser.js";
import {
    AdminStats,
    ISuperAdminRepository,
} from "../../domain/repositories/superadmin/ISuperAdminRepository.js";
import { UserModel } from "../databases/models/UserModel.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePage(page: number): number {
    return Number.isFinite(page) && page >= 1 ? Math.floor(page) : DEFAULT_PAGE;
}

function normalizeLimit(limit: number): number {
    if (!Number.isFinite(limit) || limit < 1) {
        return DEFAULT_LIMIT;
    }
    return Math.min(MAX_LIMIT, Math.floor(limit));
}

export class MongoSuperAdminRepository implements ISuperAdminRepository {
    async findAdmins(
        search: string | undefined,
        page: number,
        limit: number
    ): Promise<{
        admins: AdminUser[];
        totalRecords: number;
        stats: AdminStats;
    }> {
        const safePage = normalizePage(page);
        const safeLimit = normalizeLimit(limit);
        const skip = (safePage - 1) * safeLimit;

        const filter: Record<string, unknown> = {
            roles: "admin",
        };

        const trimmedSearch = typeof search === "string" ? search.trim() : "";
        if (trimmedSearch) {
            const safePattern = new RegExp(escapeRegex(trimmedSearch), "i");
            filter.$or = [
                { fullName: safePattern },
                { email: safePattern },
            ];
        }

        const [adminDocs, totalRecords, activeAdmins, blockedAdmins] =
            await Promise.all([
                UserModel.find(filter)
                    .select("-password")
                    .sort({ _id: -1 })
                    .skip(skip)
                    .limit(safeLimit)
                    .lean(),
                UserModel.countDocuments(filter),
                UserModel.countDocuments({ ...filter, status: "active" }),
                UserModel.countDocuments({ ...filter, status: "blocked" }),
            ]);

        const mappedAdmins: AdminUser[] = adminDocs.map((admin) => ({
            userId: admin._id.toString(),
            fullName: admin.fullName,
            email: admin.email,
            phoneNumber: admin.phoneNumber ?? "",
            roles: admin.roles,
            activeRole: admin.activeRole,
            authProvider: admin.authProvider,
            status: admin.status,
        }));

        return {
            admins: mappedAdmins,
            totalRecords,
            stats: {
                totalAdmins: totalRecords,
                activeAdmins,
                blockedAdmins,
            },
        };
    }
}

