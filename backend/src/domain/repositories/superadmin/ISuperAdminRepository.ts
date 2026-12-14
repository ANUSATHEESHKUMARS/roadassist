import type { AdminSubscription } from "../../../domain/adminSubscription/AdminSubscription.ts";
import type { User } from "../../../domain/User/entities/User.js";
import type { AdminSubscriptionFilterStatus } from "../../../application/dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import { AdminUser } from "../../../application/types/admin/AdminUser.js";

export interface AdminStats {
    totalAdmins: number;
    activeAdmins: number;
    blockedAdmins: number;
}

export interface AdminWithSubscriptionRecord {
    user: User;
    subscription: AdminSubscription | null;
}

export interface FindAdminsFilteredQuery {
    search?: string;
    filter: AdminSubscriptionFilterStatus;
    planId?: string;
    page: number;
    limit: number;
    now: Date;
}

export interface SuperAdminAdminSubscriptionStatsRecord {
    totalAdmins: number;
    activeAdmins: number;
    blockedAdmins: number;
    activePaidSubscriptions: number;
    expiredPaidSubscriptions: number;
    grandfatheredAdmins: number;
    suspendedAdmins: number;
    missingSubscriptionRecords: number;
}

export interface ISuperAdminRepository {
    findAdmins(
        search: string | undefined,
        page: number,
        limit: number
    ): Promise<{
        admins: AdminUser[];
        totalRecords: number;
        stats: AdminStats;
    }>;

    findAdminsWithSubscriptionFilter?(
        query: FindAdminsFilteredQuery
    ): Promise<{
        rows: AdminWithSubscriptionRecord[];
        totalRecords: number;
    }>;

    findAdminByIdWithSubscription?(
        userId: string
    ): Promise<AdminWithSubscriptionRecord | null>;

    getAdminSubscriptionStatistics?(
        now: Date
    ): Promise<SuperAdminAdminSubscriptionStatsRecord>;
}