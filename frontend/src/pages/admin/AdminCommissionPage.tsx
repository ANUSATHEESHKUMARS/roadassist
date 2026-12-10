import React from "react";

import {
    type TransactionTypeOption,
    WalletDashboardView,
} from "@/components/wallet/WalletDashboardView";
import { useWalletDashboard } from "@/hooks/useWalletDashboard";
import { walletService } from "@/services/wallet/walletService";

const ADMIN_TRANSACTION_TYPES: TransactionTypeOption[] = [
    { value: "BOOKING_EARNING_PENDING", label: "Pending Commission" },
    { value: "BOOKING_EARNING_RELEASED", label: "Settled Commission" },
];

export const AdminCommissionPage: React.FC = () => {
    const dashboard = useWalletDashboard({
        fetchDashboard: walletService.getAdminCommissionDashboard,
        fetchTransactions: walletService.getAdminCommissionTransactions,
    });

    return (
        <div className="space-y-6">
            <WalletDashboardView
                title="Admin Commission Pool"
                subtitle="Central Admin Commission Pool (₹40 per ₹800 scheduled booking) accumulated across pending and completed services."
                accountBadgeLabel={
                    dashboard.summary?.ownerKey ?? "SYSTEM:ADMIN_POOL"
                }
                summary={dashboard.summary}
                transactions={dashboard.transactions}
                totalRecords={dashboard.totalRecords}
                currentPage={dashboard.currentPage}
                pageSize={dashboard.pageSize}
                totalPages={dashboard.totalPages}
                filters={dashboard.filters}
                transactionTypeOptions={ADMIN_TRANSACTION_TYPES}
                loading={dashboard.loading}
                transactionsLoading={dashboard.transactionsLoading}
                error={dashboard.error}
                emptyMessage="No Central Admin Pool commission transactions recorded yet."
                onRefresh={dashboard.handleRefresh}
                onFilterChange={dashboard.handleFilterChange}
                onResetFilters={dashboard.handleResetFilters}
                onPageChange={dashboard.handlePageChange}
                onPageSizeChange={dashboard.handlePageSizeChange}
            />
        </div>
    );
};

export default AdminCommissionPage;

