import type {
    PaginatedWalletTransactionsDto,
    WalletDashboardResponseDto,
    WalletTransactionsQueryDto,
} from "../../dtos/wallet/WalletDtos.js";

export interface IGetMechanicWalletDashboardUseCase {
    getDashboard(
        mechanicId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto>;

    getTransactions(
        mechanicId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto>;
}

export interface IGetAdminCommissionDashboardUseCase {
    getDashboard(
        adminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto>;

    getTransactions(
        adminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto>;
}

export interface IGetSuperAdminRevenueDashboardUseCase {
    getDashboard(
        superAdminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto>;

    getTransactions(
        superAdminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto>;
}

