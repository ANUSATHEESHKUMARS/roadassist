import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    PaginatedWalletTransactions,
    WalletApiResponse,
    WalletDashboardResponse,
    WalletTransactionsQuery,
} from "@/types/wallet";

function serializeWalletQuery(
    query?: WalletTransactionsQuery
): Record<string, string | number> {
    if (!query) return {};
    const params: Record<string, string | number> = {};

    if (query.page !== undefined) params.page = query.page;
    if (query.limit !== undefined) params.limit = query.limit;
    if (query.type) params.type = query.type;
    if (query.direction) params.direction = query.direction;
    if (query.balanceBucket) params.balanceBucket = query.balanceBucket;
    if (query.fromDate) params.fromDate = query.fromDate;
    if (query.toDate) params.toDate = query.toDate;

    return params;
}

async function fetchDashboard(
    url: string,
    query?: WalletTransactionsQuery
): Promise<WalletDashboardResponse> {
    const response = await apiClient.get<
        WalletApiResponse<WalletDashboardResponse>
    >(url, {
        params: serializeWalletQuery(query),
    });
    if (!response.data.data) {
        throw new Error("Wallet dashboard data missing from server response");
    }
    return response.data.data;
}

async function fetchTransactions(
    url: string,
    query?: WalletTransactionsQuery
): Promise<PaginatedWalletTransactions> {
    const response = await apiClient.get<
        WalletApiResponse<PaginatedWalletTransactions>
    >(url, {
        params: serializeWalletQuery(query),
    });
    if (!response.data.data) {
        throw new Error(
            "Wallet transaction history missing from server response"
        );
    }
    return response.data.data;
}

export const walletService = {
    getMechanicDashboard(query?: WalletTransactionsQuery) {
        return fetchDashboard(API_ROUTES.MECHANIC.WALLET, query);
    },

    getMechanicTransactions(query?: WalletTransactionsQuery) {
        return fetchTransactions(API_ROUTES.MECHANIC.WALLET_TRANSACTIONS, query);
    },

    getAdminCommissionDashboard(query?: WalletTransactionsQuery) {
        return fetchDashboard(API_ROUTES.ADMIN.COMMISSIONS.WALLET, query);
    },

    getAdminCommissionTransactions(query?: WalletTransactionsQuery) {
        return fetchTransactions(
            API_ROUTES.ADMIN.COMMISSIONS.TRANSACTIONS,
            query
        );
    },

    getSuperAdminRevenueDashboard(query?: WalletTransactionsQuery) {
        return fetchDashboard(
            API_ROUTES.SUPERADMIN.PLATFORM_REVENUE.WALLET,
            query
        );
    },

    getSuperAdminRevenueTransactions(query?: WalletTransactionsQuery) {
        return fetchTransactions(
            API_ROUTES.SUPERADMIN.PLATFORM_REVENUE.TRANSACTIONS,
            query
        );
    },
};

