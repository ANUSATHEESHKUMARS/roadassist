import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../../constants/walletConfig.js";
import type { IBookingBatchLookupRepository } from "../../../domain/repositories/IBookingRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type {
    IWalletEarningsSummaryRepository,
    IWalletTransactionRepository,
} from "../../../domain/repositories/IWalletTransactionRepository.js";
import type { Booking } from "../../../domain/User/entities/Booking.js";
import type { UserRole } from "../../../domain/User/entities/User.js";
import { buildUserWalletOwnerKey } from "../../../domain/User/entities/Wallet.js";
import type { Wallet } from "../../../domain/User/entities/Wallet.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type {
    PaginatedWalletTransactionsDto,
    WalletDashboardResponseDto,
    WalletTransactionsQueryDto,
} from "../../dtos/wallet/WalletDtos.js";
import type {
    IGetAdminCommissionDashboardUseCase,
    IGetMechanicWalletDashboardUseCase,
    IGetSuperAdminRevenueDashboardUseCase,
} from "../../interfaces/wallet/IWalletDashboardUseCases.js";
import {
    type ExpectedWalletSummaryIdentity,
    WalletDashboardMapper,
} from "../../mappers/WalletDashboardMapper.js";
import {
    type NormalizedWalletTransactionFilter,
    WalletQueryValidator,
} from "../../validators/WalletQueryValidator.js";

async function assertAuthorizedActiveActor(
    userRepository: IUserRepository,
    userId: string,
    requiredRole: Extract<UserRole, "mechanic" | "admin" | "superadmin">
): Promise<void> {
    const trimmedId = typeof userId === "string" ? userId.trim() : "";
    if (!trimmedId) {
        throw new UnauthorizedError("Authentication required");
    }

    const user = await userRepository.findById(trimmedId);
    if (!user) {
        throw new UnauthorizedError("User account not found");
    }
    if (user.status !== "active") {
        throw new ForbiddenError("Account is inactive or blocked");
    }
    if (!user.roles.includes(requiredRole) || user.activeRole !== requiredRole) {
        throw new ForbiddenError(
            `Active '${requiredRole}' role is required to access this wallet`
        );
    }
}

class SharedWalletDashboardReader {
    constructor(
        private readonly walletRepository: IWalletRepository,
        private readonly walletTransactionRepository: IWalletTransactionRepository,
        private readonly walletEarningsSummaryRepository: IWalletEarningsSummaryRepository,
        private readonly bookingBatchLookupRepository: IBookingBatchLookupRepository
    ) {}

    async readDashboard(
        identity: ExpectedWalletSummaryIdentity,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto> {
        const filter = WalletQueryValidator.validateAndNormalize(query);
        const wallet = await this.resolveVerifiedWallet(identity);

        if (!wallet || !wallet.id) {
            const zeroSummary = WalletDashboardMapper.toSummaryDto(
                null,
                identity,
                { completedEarningsPaise: 0, completedBookingsCount: 0 }
            );
            const emptyTransactions =
                WalletDashboardMapper.toPaginatedTransactionsDto(
                    [],
                    0,
                    filter.page,
                    filter.limit,
                    new Map()
                );
            return WalletDashboardMapper.toDashboardResponseDto(
                zeroSummary,
                emptyTransactions
            );
        }

        const [earningsSummary, txPage] = await Promise.all([
            this.walletEarningsSummaryRepository.getCompletedEarningsSummary(
                wallet.id
            ),
            this.queryTransactionsForWallet(wallet.id, filter),
        ]);

        const summaryDto = WalletDashboardMapper.toSummaryDto(
            wallet,
            identity,
            earningsSummary
        );

        return WalletDashboardMapper.toDashboardResponseDto(summaryDto, txPage);
    }

    async readTransactions(
        identity: ExpectedWalletSummaryIdentity,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto> {
        const filter = WalletQueryValidator.validateAndNormalize(query);
        const wallet = await this.resolveVerifiedWallet(identity);

        if (!wallet || !wallet.id) {
            return WalletDashboardMapper.toPaginatedTransactionsDto(
                [],
                0,
                filter.page,
                filter.limit,
                new Map()
            );
        }

        return this.queryTransactionsForWallet(wallet.id, filter);
    }

    private async resolveVerifiedWallet(
        identity: ExpectedWalletSummaryIdentity
    ): Promise<Wallet | null> {
        const wallet = await this.walletRepository.findByOwner(
            identity.ownerRole,
            identity.ownerKey
        );

        if (!wallet) {
            return null;
        }

        if (
            wallet.ownerType !== identity.ownerType ||
            wallet.ownerRole !== identity.ownerRole ||
            wallet.ownerKey !== identity.ownerKey ||
            wallet.isWithdrawable !== identity.isWithdrawable
        ) {
            throw new ConflictError(
                `Wallet '${identity.ownerKey}' configuration does not match expected policy`,
                "WALLET_CONFIGURATION_MISMATCH"
            );
        }

        return wallet;
    }

    private async queryTransactionsForWallet(
        walletId: string,
        filter: NormalizedWalletTransactionFilter
    ): Promise<PaginatedWalletTransactionsDto> {
        const { items, total } =
            await this.walletTransactionRepository.findByWalletId({
                walletId,
                page: filter.page,
                limit: filter.limit,
                ...(filter.type !== undefined ? { type: filter.type } : {}),
                ...(filter.direction !== undefined
                    ? { direction: filter.direction }
                    : {}),
                ...(filter.balanceBucket !== undefined
                    ? { balanceBucket: filter.balanceBucket }
                    : {}),
                ...(filter.fromDate !== undefined
                    ? { fromDate: filter.fromDate }
                    : {}),
                ...(filter.toDate !== undefined ? { toDate: filter.toDate } : {}),
            });

        const bookingIds = Array.from(
            new Set(
                items
                    .map((item) => item.bookingId)
                    .filter((id): id is string => Boolean(id))
            )
        );

        const bookings =
            bookingIds.length > 0
                ? await this.bookingBatchLookupRepository.findByIds(bookingIds)
                : [];
        const bookingMap = new Map<string, Booking>(
            bookings
                .filter((b): b is Booking & { id: string } => Boolean(b.id))
                .map((b) => [b.id, b])
        );

        return WalletDashboardMapper.toPaginatedTransactionsDto(
            items,
            total,
            filter.page,
            filter.limit,
            bookingMap
        );
    }
}

export class GetMechanicWalletDashboardUseCase
    implements IGetMechanicWalletDashboardUseCase
{
    private readonly reader: SharedWalletDashboardReader;

    constructor(
        private readonly userRepository: IUserRepository,
        walletRepository: IWalletRepository,
        walletTransactionRepository: IWalletTransactionRepository,
        walletEarningsSummaryRepository: IWalletEarningsSummaryRepository,
        bookingBatchLookupRepository: IBookingBatchLookupRepository
    ) {
        this.reader = new SharedWalletDashboardReader(
            walletRepository,
            walletTransactionRepository,
            walletEarningsSummaryRepository,
            bookingBatchLookupRepository
        );
    }

    private buildIdentity(mechanicId: string): ExpectedWalletSummaryIdentity {
        return {
            ownerType: "user",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey(mechanicId),
            isWithdrawable: true,
        };
    }

    async getDashboard(
        mechanicId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto> {
        await assertAuthorizedActiveActor(
            this.userRepository,
            mechanicId,
            "mechanic"
        );
        return this.reader.readDashboard(this.buildIdentity(mechanicId), query);
    }

    async getTransactions(
        mechanicId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto> {
        await assertAuthorizedActiveActor(
            this.userRepository,
            mechanicId,
            "mechanic"
        );
        return this.reader.readTransactions(
            this.buildIdentity(mechanicId),
            query
        );
    }
}

export class GetAdminCommissionDashboardUseCase
    implements IGetAdminCommissionDashboardUseCase
{
    private readonly reader: SharedWalletDashboardReader;
    private readonly adminPoolIdentity: ExpectedWalletSummaryIdentity = {
        ownerType: "system",
        ownerRole: "admin",
        ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
        isWithdrawable: true,
    };

    constructor(
        private readonly userRepository: IUserRepository,
        walletRepository: IWalletRepository,
        walletTransactionRepository: IWalletTransactionRepository,
        walletEarningsSummaryRepository: IWalletEarningsSummaryRepository,
        bookingBatchLookupRepository: IBookingBatchLookupRepository
    ) {
        this.reader = new SharedWalletDashboardReader(
            walletRepository,
            walletTransactionRepository,
            walletEarningsSummaryRepository,
            bookingBatchLookupRepository
        );
    }

    async getDashboard(
        adminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto> {
        await assertAuthorizedActiveActor(this.userRepository, adminId, "admin");
        return this.reader.readDashboard(this.adminPoolIdentity, query);
    }

    async getTransactions(
        adminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto> {
        await assertAuthorizedActiveActor(this.userRepository, adminId, "admin");
        return this.reader.readTransactions(this.adminPoolIdentity, query);
    }
}

export class GetSuperAdminRevenueDashboardUseCase
    implements IGetSuperAdminRevenueDashboardUseCase
{
    private readonly reader: SharedWalletDashboardReader;
    private readonly platformRevenueIdentity: ExpectedWalletSummaryIdentity = {
        ownerType: "system",
        ownerRole: "platform_revenue",
        ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
        isWithdrawable: false,
    };

    constructor(
        private readonly userRepository: IUserRepository,
        walletRepository: IWalletRepository,
        walletTransactionRepository: IWalletTransactionRepository,
        walletEarningsSummaryRepository: IWalletEarningsSummaryRepository,
        bookingBatchLookupRepository: IBookingBatchLookupRepository
    ) {
        this.reader = new SharedWalletDashboardReader(
            walletRepository,
            walletTransactionRepository,
            walletEarningsSummaryRepository,
            bookingBatchLookupRepository
        );
    }

    async getDashboard(
        superAdminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<WalletDashboardResponseDto> {
        await assertAuthorizedActiveActor(
            this.userRepository,
            superAdminId,
            "superadmin"
        );
        return this.reader.readDashboard(this.platformRevenueIdentity, query);
    }

    async getTransactions(
        superAdminId: string,
        query?: WalletTransactionsQueryDto
    ): Promise<PaginatedWalletTransactionsDto> {
        await assertAuthorizedActiveActor(
            this.userRepository,
            superAdminId,
            "superadmin"
        );
        return this.reader.readTransactions(
            this.platformRevenueIdentity,
            query
        );
    }
}

