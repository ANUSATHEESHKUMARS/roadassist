import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.ts";
import type { AdminApplication } from "../adminApplication/AdminApplication.ts";
import type { AdminApplicationStatus } from "../adminApplication/AdminApplicationStatus.ts";

export interface PaginatedAdminApplicationsResult {
    applications: AdminApplication[];
    total: number;
}

export type AdminApplicationReviewSortField =
    | "createdAt"
    | "reviewedAt"
    | "status"
    | "applicantFullName";

export type AdminApplicationSortOrder = "asc" | "desc";

export type AdminApplicationReviewFilterStatus =
    | AdminApplicationStatus
    | "all";

export interface ListAdminApplicationsForReviewParams {
    page: number;
    limit: number;
    search?: string;
    status: AdminApplicationReviewFilterStatus;
    sortBy: AdminApplicationReviewSortField;
    sortOrder: AdminApplicationSortOrder;
    now: Date;
}

export interface AdminApplicationStatsCounts {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    withdrawn: number;
    expired: number;
}

export interface ApprovePendingApplicationParams {
    applicationId: string;
    reviewerId: string;
    reviewedAt: Date;
    approvalExpiresAt: Date;
}

export interface RejectPendingApplicationParams {
    applicationId: string;
    reviewerId: string;
    rejectionReason: string;
    reviewedAt: Date;
}

export interface IAdminApplicationRepository {
    create(
        application: AdminApplication,
        transaction?: ITransactionContext
    ): Promise<AdminApplication>;

    findById(id: string): Promise<AdminApplication | null>;

    findByIdAndUserId(
        id: string,
        userId: string
    ): Promise<AdminApplication | null>;

    findActiveByUserId(userId: string): Promise<AdminApplication | null>;

    findLatestByUserId(userId: string): Promise<AdminApplication | null>;

    findLatestRejectedByUserId(
        userId: string
    ): Promise<AdminApplication | null>;

    findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedAdminApplicationsResult>;

    withdrawPendingByOwner(
        applicationId: string,
        userId: string,
        withdrawnAt: Date
    ): Promise<AdminApplication | null>;

    listApplicationsForReview(
        params: ListAdminApplicationsForReviewParams
    ): Promise<PaginatedAdminApplicationsResult>;

    getApplicationStats(now: Date): Promise<AdminApplicationStatsCounts>;

    approvePending(
        params: ApprovePendingApplicationParams
    ): Promise<AdminApplication | null>;

    rejectPending(
        params: RejectPendingApplicationParams
    ): Promise<AdminApplication | null>;

    expireElapsedApprovalById(
        applicationId: string,
        now: Date,
        transaction?: ITransactionContext
    ): Promise<AdminApplication | null>;

    expireElapsedApprovedForUser(
        userId: string,
        now: Date,
        transaction?: ITransactionContext
    ): Promise<number>;
}
