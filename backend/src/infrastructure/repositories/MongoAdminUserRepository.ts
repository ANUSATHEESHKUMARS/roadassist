import { Types } from "mongoose";
import {
    AdminUser,
    AdminUserStats,
} from "../../application/types/admin/AdminUser.js";
import {
    AdminCustomerFilterOptions,
    IAdminUserRepository,
} from "../../domain/repositories/admin/IAdminUserRepository.js";
import { AccountStatus, UserRole } from "../../domain/User/entities/User.js";
import { UserModel } from "../databases/models/UserModel.js";

const EXCLUDED_NON_CUSTOMER_ROLES: UserRole[] = [
    "admin",
    "superadmin",
    "mechanic",
];

function buildCustomerOnlyConditions(): Record<string, unknown>[] {
    return [
        { roles: "user" },
        { roles: { $nin: EXCLUDED_NON_CUSTOMER_ROLES } },
        { activeRole: "user" },
    ];
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildCustomerListFilter(
    search?: string,
    filters?: AdminCustomerFilterOptions
): Record<string, unknown> {
    const andConditions: Record<string, unknown>[] =
        buildCustomerOnlyConditions();

    if (filters?.status === "active" || filters?.status === "blocked") {
        andConditions.push({ status: filters.status });
    }

    if (filters?.authProvider === "LOCAL" || filters?.authProvider === "GOOGLE") {
        andConditions.push({ authProvider: filters.authProvider });
    }

    const trimmedSearch = search?.trim();
    if (trimmedSearch) {
        const searchRegex = new RegExp(escapeRegex(trimmedSearch), "i");
        const orConditions: Record<string, unknown>[] = [
            { fullName: { $regex: searchRegex } },
            { email: { $regex: searchRegex } },
            { phoneNumber: { $regex: searchRegex } },
        ];

        if (Types.ObjectId.isValid(trimmedSearch)) {
            orConditions.push({ _id: new Types.ObjectId(trimmedSearch) });
        }

        andConditions.push({ $or: orConditions });
    }

    return { $and: andConditions };
}

export class MongoAdminUserRepository implements IAdminUserRepository {

    async findAllUser(
        search: string | undefined,
        page: number,
        limit: number,
        filters?: AdminCustomerFilterOptions
    ): Promise<{
        users: AdminUser[];
        totalRecords: number;
        stats: AdminUserStats;
    }> {
        const baseCustomerFilter: Record<string, unknown> = {
            $and: buildCustomerOnlyConditions(),
        };
        const listFilter = buildCustomerListFilter(search, filters);
        const skip = (page - 1) * limit;

        const [users, totalRecords, totalUsers, activeUsers, blockedUsers] =
            await Promise.all([
                UserModel.find(listFilter)
                    .select("-password")
                    .sort({ _id: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean(),
                UserModel.countDocuments(listFilter),
                UserModel.countDocuments(baseCustomerFilter),
                UserModel.countDocuments({
                    $and: [...buildCustomerOnlyConditions(), { status: "active" }],
                }),
                UserModel.countDocuments({
                    $and: [
                        ...buildCustomerOnlyConditions(),
                        { status: "blocked" },
                    ],
                }),
            ]);

        const mappedUser: AdminUser[] = users.map((user) => ({
            userId: user._id.toString(),
            fullName: user.fullName,
            email: user.email,
            phoneNumber: user.phoneNumber ?? "",
            roles: user.roles,
            activeRole: user.activeRole,
            authProvider: user.authProvider,
            status: user.status,
        }));

        return {
            users: mappedUser,
            totalRecords,
            stats: {
                totalUsers,
                activeUsers,
                blockedUsers,
            },
        };
    }
    async updateUserStatus(userId: string, status: AccountStatus): Promise<AdminUser | null> {
        const updatedUser = await UserModel.findByIdAndUpdate(userId,
            {$set : {status}},
            {new : true,
                runValidators:true
            }

        ).select('-password')
        .lean()
        .exec()

        if(!updatedUser){
            return null
        }
        return {
            userId:updatedUser._id.toString(),
            fullName:updatedUser.fullName,
            email:updatedUser.email,
            phoneNumber:updatedUser.phoneNumber,
            roles:updatedUser.roles,
            activeRole:updatedUser.activeRole,
            authProvider:updatedUser.authProvider,
            status:updatedUser.status
        }
    }
}


