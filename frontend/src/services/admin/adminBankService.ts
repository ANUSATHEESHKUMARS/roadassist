import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    AdminBankSubmissionDetail,
    AdminBankSubmissionsQuery,
    AdminBankVerificationCounts,
    PaginatedAdminBankSubmissions,
} from "@/types/admin/adminBank";
import type {
    BankVerificationHistoryItem,
    BankVerificationStatus,
} from "@/types/mechanic/mechanicBank";
import type { CommonResponse } from "@/types/mechanic/mechanicSchedule";

function buildQueryParams(query: AdminBankSubmissionsQuery) {
    const params: Record<string, string | number> = {
        page: query.page ?? 1,
        limit: query.limit ?? 10,
    };
    if (query.status && query.status !== "all") {
        params.status = query.status;
    }
    if (query.search && query.search.trim() !== "") {
        params.search = query.search.trim();
    }
    return params;
}

export const adminBankService = {
    async getSubmissions(
        query: AdminBankSubmissionsQuery = {}
    ): Promise<PaginatedAdminBankSubmissions> {
        const response = await apiClient.get<
            CommonResponse<PaginatedAdminBankSubmissions>
        >(API_ROUTES.ADMIN.BANK_VERIFICATIONS.BASE, {
            params: buildQueryParams(query),
        });
        if (!response.data.data) {
            throw new Error("Failed to fetch bank verification submissions");
        }
        return response.data.data;
    },

    async getVerificationCounts(): Promise<AdminBankVerificationCounts> {
        const statuses: Array<BankVerificationStatus | "all"> = [
            "all",
            "pending",
            "approved",
            "rejected",
            "changes_requested",
        ];

        const results = await Promise.all(
            statuses.map(async (status) => {
                const res = await adminBankService.getSubmissions({
                    page: 1,
                    limit: 1,
                    ...(status !== "all" ? { status } : {}),
                });
                return [status, res.total] as const;
            })
        );

        const countMap = Object.fromEntries(results) as Record<
            BankVerificationStatus | "all",
            number
        >;

        return {
            all: countMap.all ?? 0,
            pending: countMap.pending ?? 0,
            approved: countMap.approved ?? 0,
            rejected: countMap.rejected ?? 0,
            changes_requested: countMap.changes_requested ?? 0,
        };
    },

    async getSubmissionDetails(
        bankAccountId: string
    ): Promise<AdminBankSubmissionDetail> {
        const response = await apiClient.get<
            CommonResponse<AdminBankSubmissionDetail>
        >(API_ROUTES.ADMIN.BANK_VERIFICATIONS.BY_ID(bankAccountId));
        if (!response.data.data) {
            throw new Error("Bank submission details not found");
        }
        return response.data.data;
    },

    async getVerificationHistory(
        bankAccountId: string
    ): Promise<BankVerificationHistoryItem[]> {
        const response = await apiClient.get<
            CommonResponse<BankVerificationHistoryItem[]>
        >(API_ROUTES.ADMIN.BANK_VERIFICATIONS.HISTORY(bankAccountId));
        return response.data.data ?? [];
    },

    async approveSubmission(
        bankAccountId: string,
        note?: string
    ): Promise<AdminBankSubmissionDetail> {
        const body =
            note && note.trim() !== "" ? { note: note.trim() } : {};
        const response = await apiClient.patch<
            CommonResponse<AdminBankSubmissionDetail>
        >(API_ROUTES.ADMIN.BANK_VERIFICATIONS.APPROVE(bankAccountId), body);
        if (!response.data.data) {
            throw new Error("Failed to approve bank submission");
        }
        return response.data.data;
    },

    async rejectSubmission(
        bankAccountId: string,
        reason: string
    ): Promise<AdminBankSubmissionDetail> {
        const response = await apiClient.patch<
            CommonResponse<AdminBankSubmissionDetail>
        >(API_ROUTES.ADMIN.BANK_VERIFICATIONS.REJECT(bankAccountId), {
            reason: reason.trim(),
        });
        if (!response.data.data) {
            throw new Error("Failed to reject bank submission");
        }
        return response.data.data;
    },

    async requestCorrections(
        bankAccountId: string,
        reason: string
    ): Promise<AdminBankSubmissionDetail> {
        const response = await apiClient.patch<
            CommonResponse<AdminBankSubmissionDetail>
        >(
            API_ROUTES.ADMIN.BANK_VERIFICATIONS.REQUEST_CORRECTIONS(
                bankAccountId
            ),
            {
                reason: reason.trim(),
            }
        );
        if (!response.data.data) {
            throw new Error("Failed to request corrections");
        }
        return response.data.data;
    },
};

