import React from "react";

import {
    type TransactionTypeOption,
    WalletDashboardView,
} from "@/components/wallet/WalletDashboardView";
import { useWalletDashboard } from "@/hooks/useWalletDashboard";
import { walletService } from "@/services/wallet/walletService";

const SUPER_ADMIN_TRANSACTION_TYPES: TransactionTypeOption[] = [
    { value: "BOOKING_EARNING_PENDING", label: "Pending Platform Fee" },
    {
        value: "PLATFORM_REVENUE_CREDITED",
        label: "Settled Platform Revenue",
    },
    {
        value: "EMERGENCY_EARNING_PENDING",
        label: "Emergency Pending Credit",
    },
    {
        value: "EMERGENCY_PLATFORM_REVENUE_CREDITED",
        label: "Emergency Platform Revenue",
    },
    {
        value: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
        label: "Admin Subscription Revenue",
    },
    {
        value: "USER_SUBSCRIPTION_REVENUE_CREDITED",
        label: "User Subscription Revenue",
    },
];

export const SuperAdminRevenuePage: React.FC = () => {
    const dashboard = useWalletDashboard({
        fetchDashboard: walletService.getSuperAdminRevenueDashboard,
        fetchTransactions: walletService.getSuperAdminRevenueTransactions,
    });

    return (
        <div className="space-y-6">
            <WalletDashboardView
                title="Platform Revenue"
                subtitle="Dedicated Platform Revenue Account tracked across scheduled bookings, emergency requests, Admin subscriptions, and User Premium subscriptions."
                accountBadgeLabel={
                    dashboard.summary?.ownerKey ?? "SYSTEM:PLATFORM_REVENUE"
                }
                nonWithdrawableNotice="Platform Revenue is an internal accounting revenue ledger (isWithdrawable: false) and is never eligible for withdrawals."
                summary={dashboard.summary}
                transactions={dashboard.transactions}
                totalRecords={dashboard.totalRecords}
                currentPage={dashboard.currentPage}
                pageSize={dashboard.pageSize}
                totalPages={dashboard.totalPages}
                filters={dashboard.filters}
                transactionTypeOptions={SUPER_ADMIN_TRANSACTION_TYPES}
                loading={dashboard.loading}
                transactionsLoading={dashboard.transactionsLoading}
                error={dashboard.error}
                emptyMessage="No platform revenue transactions recorded yet."
                onRefresh={dashboard.handleRefresh}
                onFilterChange={dashboard.handleFilterChange}
                onResetFilters={dashboard.handleResetFilters}
                onPageChange={dashboard.handlePageChange}
                onPageSizeChange={dashboard.handlePageSizeChange}
            />
        </div>
    );
};

export default SuperAdminRevenuePage;

