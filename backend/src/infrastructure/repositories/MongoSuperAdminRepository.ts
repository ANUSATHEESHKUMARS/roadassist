import { Types } from "mongoose";
import { AdminSubscriptionMapper } from "../../application/mappers/AdminSubscriptionMapper.ts";
import { UserMapper } from "../../application/mappers/UserMapper.js";
import { AdminUser } from "../../application/types/admin/AdminUser.js";
import type { AdminSubscription } from "../../domain/adminSubscription/AdminSubscription.ts";
import {
    AdminStats,
    type AdminWithSubscriptionRecord,
    type FindAdminsFilteredQuery,
    ISuperAdminRepository,
    type SuperAdminAdminSubscriptionStatsRecord,
} from "../../domain/repositories/superadmin/ISuperAdminRepository.js";
import {
    AdminSubscriptionModel,
    type AdminSubscriptionSchemaDoc,
} from "../databases/models/AdminSubscriptionModel.ts";
import { type IUserDocuments, UserModel } from "../databases/models/UserModel.js";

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

function buildAdminUserBaseMatch(search?: string): Record<string, unknown> {
    const filter: Record<string, unknown> = {
        roles: "admin",
    };

    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    if (trimmedSearch) {
        const safePattern = new RegExp(escapeRegex(trimmedSearch), "i");
        filter.$or = [
            { fullName: safePattern },
            { email: safePattern },
            { phoneNumber: safePattern },
        ];
    }

    return filter;
}

function buildPreLookupFilterMatch(
    filter: FindAdminsFilteredQuery["filter"]
): Record<string, unknown> {
    switch (filter) {
        case "grandfathered":
            return { isGrandfatheredAdmin: true };
        case "suspended":
            return { adminSuspended: true };
        case "blocked":
            return { status: "blocked" };
        case "active_paid":
        case "expired_paid":
        case "missing_subscription":
            return { isGrandfatheredAdmin: { $ne: true } };
        case "all":
        default:
            return {};
    }
}

function buildPostLookupFilterMatch(
    query: FindAdminsFilteredQuery
): Record<string, unknown> {
    const match: Record<string, unknown> = {};

    if (query.planId && Types.ObjectId.isValid(query.planId)) {
        match["currentSub.planId"] = new Types.ObjectId(query.planId);
    }

    switch (query.filter) {
        case "active_paid":
            match["currentSub"] = { $ne: null };
            match["currentSub.expiresAt"] = { $gt: query.now };
            break;
        case "expired_paid":
            match["currentSub"] = { $ne: null };
            match["currentSub.expiresAt"] = { $lte: query.now };
            break;
        case "missing_subscription":
            match["currentSub"] = null;
            break;
        default:
            break;
    }

    return match;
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

        const filter = buildAdminUserBaseMatch(search);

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
            ...(admin.isGrandfatheredAdmin !== undefined
                ? { isGrandfatheredAdmin: Boolean(admin.isGrandfatheredAdmin) }
                : {}),
            ...(admin.adminGrandfatheredAt !== undefined
                ? { adminGrandfatheredAt: admin.adminGrandfatheredAt }
                : {}),
            ...(admin.adminSuspended !== undefined
                ? { adminSuspended: Boolean(admin.adminSuspended) }
                : {}),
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

    async findAdminsWithSubscriptionFilter(
        query: FindAdminsFilteredQuery
    ): Promise<{
        rows: AdminWithSubscriptionRecord[];
        totalRecords: number;
    }> {
        const safePage = normalizePage(query.page);
        const safeLimit = normalizeLimit(query.limit);
        const skip = (safePage - 1) * safeLimit;

        const baseMatch = {
            ...buildAdminUserBaseMatch(query.search),
            ...buildPreLookupFilterMatch(query.filter),
        };
        const postMatch = buildPostLookupFilterMatch(query);

        const pipeline: Array<Record<string, unknown>> = [
            { $match: baseMatch },
            {
                $lookup: {
                    from: "adminsubscriptions",
                    localField: "_id",
                    foreignField: "userId",
                    as: "subDocs",
                },
            },
            {
                $addFields: {
                    currentSub: {
                        $ifNull: [{ $arrayElemAt: ["$subDocs", 0] }, null],
                    },
                },
            },
        ];

        if (Object.keys(postMatch).length > 0) {
            pipeline.push({ $match: postMatch });
        }

        pipeline.push(
            { $sort: { _id: -1 } },
            {
                $facet: {
                    items: [
                        { $skip: skip },
                        { $limit: safeLimit },
                        {
                            $project: {
                                password: 0,
                                googleId: 0,
                                subDocs: 0,
                            },
                        },
                    ],
                    totalCount: [{ $count: "count" }],
                },
            }
        );

        const aggregated = await UserModel.aggregate<{
            items: Array<
                IUserDocuments & {
                    currentSub: AdminSubscriptionSchemaDoc | null;
                }
            >;
            totalCount: Array<{ count: number }>;
        }>(pipeline as never[]).exec();

        const first = aggregated[0];
        const items = first?.items ?? [];
        const totalRecords = first?.totalCount?.[0]?.count ?? 0;

        const rows: AdminWithSubscriptionRecord[] = items.map((doc) => ({
            user: UserMapper.toDomain(doc),
            subscription: doc.currentSub
                ? AdminSubscriptionMapper.subscriptionToDomain(doc.currentSub)
                : null,
        }));

        return { rows, totalRecords };
    }

    async findAdminByIdWithSubscription(
        userId: string
    ): Promise<AdminWithSubscriptionRecord | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }

        const [userDoc, subDoc] = await Promise.all([
            UserModel.findOne({
                _id: new Types.ObjectId(userId),
                roles: "admin",
            })
                .select("-password -googleId")
                .lean()
                .exec(),
            AdminSubscriptionModel.findOne({
                userId: new Types.ObjectId(userId),
            })
                .lean()
                .exec(),
        ]);

        if (!userDoc) {
            return null;
        }

        const subscription: AdminSubscription | null = subDoc
            ? AdminSubscriptionMapper.subscriptionToDomain(
                  subDoc as AdminSubscriptionSchemaDoc
              )
            : null;

        return {
            user: UserMapper.toDomain(userDoc as IUserDocuments),
            subscription,
        };
    }

    async getAdminSubscriptionStatistics(
        now: Date
    ): Promise<SuperAdminAdminSubscriptionStatsRecord> {
        const rows =
            await UserModel.aggregate<SuperAdminAdminSubscriptionStatsRecord>([
                { $match: { roles: "admin" } },
                {
                    $lookup: {
                        from: "adminsubscriptions",
                        localField: "_id",
                        foreignField: "userId",
                        as: "subDocs",
                    },
                },
                {
                    $addFields: {
                        currentSub: {
                            $ifNull: [{ $arrayElemAt: ["$subDocs", 0] }, null],
                        },
                    },
                },
                {
                    $group: {
                        _id: null,
                        totalAdmins: { $sum: 1 },
                        activeAdmins: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "active"] }, 1, 0],
                            },
                        },
                        blockedAdmins: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "blocked"] }, 1, 0],
                            },
                        },
                        grandfatheredAdmins: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$isGrandfatheredAdmin", true] },
                                    1,
                                    0,
                                ],
                            },
                        },
                        suspendedAdmins: {
                            $sum: {
                                $cond: [{ $eq: ["$adminSuspended", true] }, 1, 0],
                            },
                        },
                        activePaidSubscriptions: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            {
                                                $ne: [
                                                    "$isGrandfatheredAdmin",
                                                    true,
                                                ],
                                            },
                                            { $ne: ["$currentSub", null] },
                                            { $gt: ["$currentSub.expiresAt", now] },
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                        expiredPaidSubscriptions: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            {
                                                $ne: [
                                                    "$isGrandfatheredAdmin",
                                                    true,
                                                ],
                                            },
                                            { $ne: ["$currentSub", null] },
                                            {
                                                $lte: [
                                                    "$currentSub.expiresAt",
                                                    now,
                                                ],
                                            },
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                        missingSubscriptionRecords: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            {
                                                $ne: [
                                                    "$isGrandfatheredAdmin",
                                                    true,
                                                ],
                                            },
                                            { $eq: ["$currentSub", null] },
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                    },
                },
            ]).exec();

        const first = rows[0];
        if (!first) {
            return {
                totalAdmins: 0,
                activeAdmins: 0,
                blockedAdmins: 0,
                activePaidSubscriptions: 0,
                expiredPaidSubscriptions: 0,
                grandfatheredAdmins: 0,
                suspendedAdmins: 0,
                missingSubscriptionRecords: 0,
            };
        }

        return {
            totalAdmins: first.totalAdmins,
            activeAdmins: first.activeAdmins,
            blockedAdmins: first.blockedAdmins,
            activePaidSubscriptions: first.activePaidSubscriptions,
            expiredPaidSubscriptions: first.expiredPaidSubscriptions,
            grandfatheredAdmins: first.grandfatheredAdmins,
            suspendedAdmins: first.suspendedAdmins,
            missingSubscriptionRecords: first.missingSubscriptionRecords,
        };
    }
}

