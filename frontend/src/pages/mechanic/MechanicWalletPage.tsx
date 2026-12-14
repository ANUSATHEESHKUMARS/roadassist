import React from "react";
import { Link } from "react-router-dom";

import {
    type TransactionTypeOption,
    WalletDashboardView,
} from "@/components/wallet/WalletDashboardView";
import { useWalletDashboard } from "@/hooks/useWalletDashboard";
import { walletService } from "@/services/wallet/walletService";

const MECHANIC_TRANSACTION_TYPES: TransactionTypeOption[] = [
    { value: "BOOKING_EARNING_PENDING", label: "Pending Credit" },
    { value: "BOOKING_EARNING_RELEASED", label: "Booking Settlement" },
    { value: "EMERGENCY_EARNING_PENDING", label: "Emergency Pending Credit" },
    { value: "EMERGENCY_EARNING_RELEASED", label: "Emergency Settlement" },
];

export const MechanicWalletPage: React.FC = () => {
    const dashboard = useWalletDashboard({
        fetchDashboard: walletService.getMechanicDashboard,
        fetchTransactions: walletService.getMechanicTransactions,
    });

    return (
        <div className="mx-auto max-w-6xl">
            <WalletDashboardView
                title="My Wallet"
                subtitle="Track your scheduled booking earnings across pending credits and settled balances."
                accountBadgeLabel={dashboard.summary?.ownerKey}
                summary={dashboard.summary}
                transactions={dashboard.transactions}
                totalRecords={dashboard.totalRecords}
                currentPage={dashboard.currentPage}
                pageSize={dashboard.pageSize}
                totalPages={dashboard.totalPages}
                filters={dashboard.filters}
                transactionTypeOptions={MECHANIC_TRANSACTION_TYPES}
                loading={dashboard.loading}
                transactionsLoading={dashboard.transactionsLoading}
                error={dashboard.error}
                emptyMessage="Complete your first paid scheduled booking to start earning in your wallet."
                onRefresh={dashboard.handleRefresh}
                onFilterChange={dashboard.handleFilterChange}
                onResetFilters={dashboard.handleResetFilters}
                onPageChange={dashboard.handlePageChange}
                onPageSizeChange={dashboard.handlePageSizeChange}
                renderBookingRef={(booking) => (
                    <Link
                        to={`/mechanic/bookings/${booking.bookingId}`}
                        className="font-mono text-xs font-semibold text-primary hover:underline"
                    >
                        {booking.bookingReference}
                    </Link>
                )}
            />
        </div>
    );
};

export default MechanicWalletPage;

