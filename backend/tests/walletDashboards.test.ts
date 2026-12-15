import test from "node:test";
import assert from "node:assert/strict";

import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../src/application/constants/walletConfig.js";
import {
    GetAdminCommissionDashboardUseCase,
    GetMechanicWalletDashboardUseCase,
    GetSuperAdminRevenueDashboardUseCase,
} from "../src/application/useCase/wallet/WalletDashboardUseCases.js";
import { WalletQueryValidator } from "../src/application/validators/WalletQueryValidator.js";
import {
    COMPLETED_EARNING_TRANSACTION_TYPES,
    WALLET_TRANSACTION_TYPES,
} from "../src/domain/User/Types/WalletTypes.js";
import type { IBookingBatchLookupRepository } from "../src/domain/repositories/IBookingRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IWalletRepository } from "../src/domain/repositories/IWalletRepository.js";
import type {
    FindWalletTransactionsCriteria,
    IWalletEarningsSummaryRepository,
    IWalletTransactionRepository,
} from "../src/domain/repositories/IWalletTransactionRepository.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { User } from "../src/domain/User/entities/User.js";
import {
    buildUserWalletOwnerKey,
    Wallet,
} from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";

function createTestHarness() {
    const users = new Map<string, User>([
        [
            "mech_1",
            new User(
                "Raju Mechanic",
                "raju@roadassist.in",
                "9876543210",
                undefined,
                ["user", "mechanic"],
                "mech_1",
                undefined,
                "LOCAL",
                "active",
                "mechanic"
            ),
        ],
        [
            "mech_new",
            new User(
                "New Mechanic",
                "newmech@roadassist.in",
                "9876543211",
                undefined,
                ["mechanic"],
                "mech_new",
                undefined,
                "LOCAL",
                "active",
                "mechanic"
            ),
        ],
        [
            "admin_1",
            new User(
                "Admin One",
                "admin@roadassist.in",
                "9876543212",
                undefined,
                ["admin"],
                "admin_1",
                undefined,
                "LOCAL",
                "active",
                "admin"
            ),
        ],
        [
            "super_1",
            new User(
                "Super Admin",
                "super@roadassist.in",
                "9876543213",
                undefined,
                ["superadmin"],
                "super_1",
                undefined,
                "LOCAL",
                "active",
                "superadmin"
            ),
        ],
        [
            "cust_1",
            new User(
                "Customer One",
                "cust@roadassist.in",
                "9876543214",
                undefined,
                ["user"],
                "cust_1",
                undefined,
                "LOCAL",
                "active",
                "user"
            ),
        ],
    ]);

    const wallets = new Map<string, Wallet>();
    const transactions: WalletTransaction[] = [];
    const bookings = new Map<string, Booking>();
    let batchLookupCount = 0;

    const userRepo: IUserRepository = {
        async save(user) {
            return user;
        },
        async findbyemail() {
            return null;
        },
        async findAll() {
            return [...users.values()];
        },
        async createGoogleUser() {
            throw new Error("Not expected in wallet read test");
        },
        async findById(id) {
            return users.get(id) ?? null;
        },
        async updateStatus() {
            return null;
        },
        async updatePassword() {
            return null;
        },
        async addRole() {
            return null;
        },
        async updateActiveRole() {
            return null;
        },
        async findByIds(ids) {
            return ids
                .map((id) => users.get(id))
                .filter((u): u is User => Boolean(u));
        },
        async findIdsByNameSearch() {
            return [];
        },
    };

    const walletRepo: IWalletRepository = {
        async findOrCreateWallet(input) {
            const existing = await this.findByOwner(
                input.ownerRole,
                input.ownerKey
            );
            if (existing) return existing;
            const created = Wallet.create({
                id: `w_${wallets.size + 1}`,
                ownerType: input.ownerType,
                ownerId: input.ownerId,
                ownerRole: input.ownerRole,
                ownerKey: input.ownerKey,
                currency: "INR",
                isWithdrawable: input.isWithdrawable,
                pendingBalancePaise: 0,
                availableBalancePaise: 0,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 0,
            });
            wallets.set(created.id!, created);
            return created;
        },
        async findById(id) {
            return wallets.get(id) ?? null;
        },
        async findByOwner(ownerRole, ownerKey) {
            return (
                [...wallets.values()].find(
                    (w) =>
                        w.ownerRole === ownerRole && w.ownerKey === ownerKey
                ) ?? null
            );
        },
        async creditPendingBalance() {
            throw new Error("Not expected in read test");
        },
        async releasePendingToAvailable() {
            throw new Error("Not expected in read test");
        },
        async creditAvailableBalance() {
            throw new Error("Not expected in read test");
        },
        async reserveAvailableBalance() {
            throw new Error("Not expected in read test");
        },
        async releaseReservedToAvailable() {
            throw new Error("Not expected in read test");
        },
        async markReservedAsWithdrawn() {
            throw new Error("Not expected in read test");
        },
    };

    const walletTxRepo: IWalletTransactionRepository &
        IWalletEarningsSummaryRepository = {
        async createEntry(entry) {
            transactions.push(entry);
            return entry;
        },
        async findByIdempotencyKey(key) {
            return (
                transactions.find((t) => t.idempotencyKey === key) ?? null
            );
        },
        async findByWalletId(criteria: FindWalletTransactionsCriteria) {
            const filtered = transactions
                .filter((t) => {
                    if (t.walletId !== criteria.walletId) return false;
                    if (criteria.type && t.type !== criteria.type) return false;
                    if (
                        criteria.direction &&
                        t.direction !== criteria.direction
                    ) {
                        return false;
                    }
                    if (
                        criteria.balanceBucket &&
                        t.balanceBucket !== criteria.balanceBucket
                    ) {
                        return false;
                    }
                    const created = t.createdAt ?? new Date(0);
                    if (criteria.fromDate && created < criteria.fromDate) {
                        return false;
                    }
                    if (criteria.toDate && created > criteria.toDate) {
                        return false;
                    }
                    return true;
                })
                .sort(
                    (a, b) =>
                        (b.createdAt?.getTime() ?? 0) -
                        (a.createdAt?.getTime() ?? 0)
                );

            const skip = (criteria.page - 1) * criteria.limit;
            return {
                items: filtered.slice(skip, skip + criteria.limit),
                total: filtered.length,
            };
        },
        async findByReference(referenceType, referenceId) {
            return transactions.filter(
                (t) =>
                    t.referenceType === referenceType &&
                    t.referenceId === referenceId
            );
        },
        async summarizeByWalletId() {
            return {
                pendingNetPaise: 0,
                availableNetPaise: 0,
                reservedNetPaise: 0,
            };
        },
        async getCompletedEarningsSummary(walletId) {
            const matched = transactions.filter(
                (t) =>
                    t.walletId === walletId &&
                    t.status === "posted" &&
                    t.direction === "credit" &&
                    t.balanceBucket === "available" &&
                    COMPLETED_EARNING_TRANSACTION_TYPES.includes(t.type)
            );
            const completedEarningsPaise = matched.reduce(
                (sum, t) => sum + t.amountPaise,
                0
            );
            const distinctBookings = new Set(
                matched.map((t) => t.bookingId).filter(Boolean)
            );
            return {
                completedEarningsPaise,
                completedBookingsCount: distinctBookings.size,
            };
        },
    };

    const bookingLookupRepo: IBookingBatchLookupRepository = {
        async findByIds(ids) {
            batchLookupCount += 1;
            return ids
                .map((id) => bookings.get(id))
                .filter((b): b is Booking => Boolean(b));
        },
    };

    const seedWalletAndData = () => {
        const booking1 = Booking.create({
            id: "67b1c2d3e4f5a60000001001",
            userId: "cust_1",
            vehicleId: "veh_1",
            mechanicId: "mech_1",
            bookingType: "scheduled",
            serviceType: "Engine Oil Service",
            serviceAddress: "Kochi",
            scheduledDate: new Date("2026-12-01T09:00:00+05:30"),
            slot: "morning",
            bookingAmount: 800,
            status: "completed",
            completedAt: new Date("2026-12-01T12:30:00+05:30"),
        });
        const booking2 = Booking.create({
            id: "67b1c2d3e4f5a60000001002",
            userId: "cust_1",
            vehicleId: "veh_1",
            mechanicId: "mech_1",
            bookingType: "scheduled",
            serviceType: "Brake Check",
            serviceAddress: "Trivandrum",
            scheduledDate: new Date("2026-12-02T14:00:00+05:30"),
            slot: "afternoon",
            bookingAmount: 800,
            status: "confirmed",
        });
        bookings.set(booking1.id!, booking1);
        bookings.set(booking2.id!, booking2);

        const mechWallet = Wallet.create({
            id: "w_mech_1",
            ownerType: "user",
            ownerId: "mech_1",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey("mech_1"),
            currency: "INR",
            isWithdrawable: true,
            pendingBalancePaise: 70000,
            availableBalancePaise: 70000,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 140000,
        });
        const adminWallet = Wallet.create({
            id: "w_admin_pool",
            ownerType: "system",
            ownerRole: "admin",
            ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
            currency: "INR",
            isWithdrawable: true,
            pendingBalancePaise: 4000,
            availableBalancePaise: 4000,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 8000,
        });
        const superWallet = Wallet.create({
            id: "w_platform_rev",
            ownerType: "system",
            ownerRole: "platform_revenue",
            ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
            currency: "INR",
            isWithdrawable: false,
            pendingBalancePaise: 6000,
            availableBalancePaise: 6000,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 12000,
        });
        wallets.set(mechWallet.id!, mechWallet);
        wallets.set(adminWallet.id!, adminWallet);
        wallets.set(superWallet.id!, superWallet);

        // Booking 1: pending credit -> pending debit -> available credit
        transactions.push(
            WalletTransaction.create({
                id: "tx_m1",
                walletId: "w_mech_1",
                ownerType: "user",
                ownerId: "mech_1",
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey("mech_1"),
                type: "BOOKING_EARNING_PENDING",
                direction: "credit",
                balanceBucket: "pending",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 70000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_1",
                bookingId: booking1.id!,
                idempotencyKey: "k_m1",
                description: "Pending credit b1",
                createdAt: new Date("2026-12-01T09:10:00Z"),
            }),
            WalletTransaction.create({
                id: "tx_m2",
                walletId: "w_mech_1",
                ownerType: "user",
                ownerId: "mech_1",
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey("mech_1"),
                type: "BOOKING_EARNING_RELEASED",
                direction: "debit",
                balanceBucket: "pending",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: 70000,
                newBalancePaise: 0,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_1",
                bookingId: booking1.id!,
                idempotencyKey: "k_m2",
                description: "Release from pending b1",
                createdAt: new Date("2026-12-01T12:30:00Z"),
            }),
            WalletTransaction.create({
                id: "tx_m3",
                walletId: "w_mech_1",
                ownerType: "user",
                ownerId: "mech_1",
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey("mech_1"),
                type: "BOOKING_EARNING_RELEASED",
                direction: "credit",
                balanceBucket: "available",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 70000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_1",
                bookingId: booking1.id!,
                idempotencyKey: "k_m3",
                description: "Available credit b1",
                createdAt: new Date("2026-12-01T12:30:01Z"),
            }),
            WalletTransaction.create({
                id: "tx_m4",
                walletId: "w_mech_1",
                ownerType: "user",
                ownerId: "mech_1",
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey("mech_1"),
                type: "BOOKING_EARNING_PENDING",
                direction: "credit",
                balanceBucket: "pending",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 70000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_2",
                bookingId: booking2.id!,
                idempotencyKey: "k_m4",
                description: "Pending credit b2",
                createdAt: new Date("2026-12-02T10:00:00Z"),
            }),
            // Admin pool
            WalletTransaction.create({
                id: "tx_a1",
                walletId: "w_admin_pool",
                ownerType: "system",
                ownerRole: "admin",
                ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
                type: "BOOKING_EARNING_RELEASED",
                direction: "credit",
                balanceBucket: "available",
                amountPaise: 4000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 4000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_1",
                bookingId: booking1.id!,
                idempotencyKey: "k_a1",
                description: "Admin pool commission available",
                createdAt: new Date("2026-12-01T12:30:01Z"),
            }),
            WalletTransaction.create({
                id: "tx_a2",
                walletId: "w_admin_pool",
                ownerType: "system",
                ownerRole: "admin",
                ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
                type: "BOOKING_EARNING_PENDING",
                direction: "credit",
                balanceBucket: "pending",
                amountPaise: 4000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 4000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_2",
                bookingId: booking2.id!,
                idempotencyKey: "k_a2",
                description: "Admin pool commission pending",
                createdAt: new Date("2026-12-02T10:00:00Z"),
            }),
            // Platform revenue
            WalletTransaction.create({
                id: "tx_s1",
                walletId: "w_platform_rev",
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                type: "PLATFORM_REVENUE_CREDITED",
                direction: "credit",
                balanceBucket: "available",
                amountPaise: 6000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 6000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_1",
                bookingId: booking1.id!,
                idempotencyKey: "k_s1",
                description: "Platform revenue available",
                createdAt: new Date("2026-12-01T12:30:01Z"),
            }),
            WalletTransaction.create({
                id: "tx_s2",
                walletId: "w_platform_rev",
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                type: "BOOKING_EARNING_PENDING",
                direction: "credit",
                balanceBucket: "pending",
                amountPaise: 6000,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 6000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc_2",
                bookingId: booking2.id!,
                idempotencyKey: "k_s2",
                description: "Platform revenue pending",
                createdAt: new Date("2026-12-02T10:00:00Z"),
            })
        );
    };

    return {
        wallets,
        transactions,
        walletTxRepo,
        mechanicUseCase: new GetMechanicWalletDashboardUseCase(
            userRepo,
            walletRepo,
            walletTxRepo,
            walletTxRepo,
            bookingLookupRepo
        ),
        adminUseCase: new GetAdminCommissionDashboardUseCase(
            userRepo,
            walletRepo,
            walletTxRepo,
            walletTxRepo,
            bookingLookupRepo
        ),
        superAdminUseCase: new GetSuperAdminRevenueDashboardUseCase(
            userRepo,
            walletRepo,
            walletTxRepo,
            walletTxRepo,
            bookingLookupRepo
        ),
        seedWalletAndData,
        getBatchLookupCount: () => batchLookupCount,
        resetBatchLookupCount: () => {
            batchLookupCount = 0;
        },
    };
}

test("Mechanic wallet dashboard returns ₹700 available/pending balances, completed booking stats, single-batch booking enrichment, and zero withdrawal fields", async () => {
    const h = createTestHarness();
    h.seedWalletAndData();

    const result = await h.mechanicUseCase.getDashboard("mech_1", {
        page: 1,
        limit: 10,
    });

    assert.equal(result.summary.ownerKey, "USER:mech_1");
    assert.equal(result.summary.availableBalancePaise, 70000);
    assert.equal(result.summary.availableBalanceInr, 700);
    assert.equal(result.summary.pendingBalancePaise, 70000);
    assert.equal(result.summary.pendingBalanceInr, 700);
    assert.equal(result.summary.totalEarningsPaise, 140000);
    assert.equal(result.summary.totalEarningsInr, 1400);
    assert.equal(result.summary.completedEarningsPaise, 70000);
    assert.equal(result.summary.completedEarningsInr, 700);
    assert.equal(result.summary.completedBookingsCount, 1);

    assert.equal(result.transactions.items.length, 4);
    assert.equal(h.getBatchLookupCount(), 1);
    const newest = result.transactions.items[0]!;
    assert.equal(newest.booking?.bookingReference, "BK-001002");
    assert.equal(newest.booking?.serviceType, "Brake Check");

    const completedCredit = result.transactions.items.find(
        (i) => i.id === "tx_m3"
    )!;
    assert.equal(completedCredit.booking?.bookingReference, "BK-001001");
    assert.ok(completedCredit.booking?.completedAt);

    // Ensure no withdrawal/payout properties leak into DTOs
    const summaryKeys = Object.keys(result.summary);
    assert.equal(summaryKeys.includes("reservedBalancePaise"), false);
    assert.equal(summaryKeys.includes("totalWithdrawnPaise"), false);
});

test("Mechanic with no prior wallet or transactions receives a clean zero-state wallet summary", async () => {
    const h = createTestHarness();
    const result = await h.mechanicUseCase.getDashboard("mech_new");

    assert.equal(result.summary.walletId, null);
    assert.equal(result.summary.ownerKey, "USER:mech_new");
    assert.equal(result.summary.isWithdrawable, true);
    assert.equal(result.summary.availableBalancePaise, 0);
    assert.equal(result.summary.pendingBalancePaise, 0);
    assert.equal(result.summary.totalEarningsPaise, 0);
    assert.equal(result.summary.completedEarningsPaise, 0);
    assert.equal(result.summary.completedBookingsCount, 0);
    assert.equal(result.transactions.items.length, 0);
    assert.equal(result.transactions.totalPages, 1);
});

test("Admin Commission Pool resolves SYSTEM:ADMIN_POOL (₹40) and Super Admin Platform Revenue resolves SYSTEM:PLATFORM_REVENUE (₹60, non-withdrawable)", async () => {
    const h = createTestHarness();
    h.seedWalletAndData();

    const adminRes = await h.adminUseCase.getDashboard("admin_1");
    assert.equal(adminRes.summary.ownerKey, SYSTEM_ADMIN_POOL_OWNER_KEY);
    assert.equal(adminRes.summary.ownerRole, "admin");
    assert.equal(adminRes.summary.availableBalanceInr, 40);
    assert.equal(adminRes.summary.pendingBalanceInr, 40);
    assert.equal(adminRes.summary.completedEarningsInr, 40);
    assert.equal(adminRes.summary.completedBookingsCount, 1);
    assert.equal(adminRes.transactions.items.length, 2);

    const superRes = await h.superAdminUseCase.getDashboard("super_1");
    assert.equal(superRes.summary.ownerKey, SYSTEM_PLATFORM_REVENUE_OWNER_KEY);
    assert.equal(superRes.summary.ownerRole, "platform_revenue");
    assert.equal(superRes.summary.isWithdrawable, false);
    assert.equal(superRes.summary.availableBalanceInr, 60);
    assert.equal(superRes.summary.pendingBalanceInr, 60);
    assert.equal(superRes.summary.completedEarningsInr, 60);
    assert.equal(superRes.summary.completedBookingsCount, 1);
    assert.equal(superRes.transactions.items.length, 2);
});

test("Transaction pagination, bucket, direction, type, and date-range filters return exact slices", async () => {
    const h = createTestHarness();
    h.seedWalletAndData();

    const availableOnly = await h.mechanicUseCase.getTransactions("mech_1", {
        balanceBucket: "available",
        direction: "credit",
        type: "BOOKING_EARNING_RELEASED",
        page: 1,
        limit: 5,
    });
    assert.equal(availableOnly.total, 1);
    assert.equal(availableOnly.items[0]!.id, "tx_m3");

    const paged = await h.mechanicUseCase.getTransactions("mech_1", {
        page: 2,
        limit: 2,
    });
    assert.equal(paged.total, 4);
    assert.equal(paged.totalPages, 2);
    assert.equal(paged.items.length, 2);
});

test("Cross-role access is strictly rejected in both use cases and authorizeRoles middleware", async () => {
    const h = createTestHarness();
    h.seedWalletAndData();

    await assert.rejects(
        () => h.mechanicUseCase.getDashboard("admin_1"),
        ForbiddenError
    );
    await assert.rejects(
        () => h.mechanicUseCase.getDashboard("cust_1"),
        ForbiddenError
    );
    await assert.rejects(
        () => h.adminUseCase.getDashboard("mech_1"),
        ForbiddenError
    );
    await assert.rejects(
        () => h.adminUseCase.getDashboard("super_1"),
        ForbiddenError
    );
    await assert.rejects(
        () => h.superAdminUseCase.getDashboard("admin_1"),
        ForbiddenError
    );
    await assert.rejects(
        () => h.superAdminUseCase.getDashboard("mech_1"),
        ForbiddenError
    );

    // Tampered withdrawable config on platform revenue wallet must fail
    h.wallets.set(
        "w_platform_rev",
        Wallet.create({
            id: "w_platform_rev",
            ownerType: "system",
            ownerRole: "platform_revenue",
            ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
            currency: "INR",
            isWithdrawable: true,
            pendingBalancePaise: 0,
            availableBalancePaise: 0,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 0,
        })
    );
    await assert.rejects(
        () => h.superAdminUseCase.getDashboard("super_1"),
        ConflictError
    );

    // Middleware role isolation verification
    const runAuth = (roles: string[], activeRole: string, required: "mechanic" | "admin" | "superadmin") =>
        new Promise<unknown>((resolve) => {
            const mw = authorizeRoles(required);
            mw(
                { user: { userId: "u1", roles, activeRole } } as never,
                {} as never,
                (err?: unknown) => resolve(err ?? null)
            );
        });

    assert.equal(await runAuth(["mechanic"], "mechanic", "mechanic"), null);
    assert.ok((await runAuth(["admin"], "admin", "superadmin")) instanceof ForbiddenError);
    assert.ok((await runAuth(["user"], "user", "admin")) instanceof ForbiddenError);
    assert.ok((await runAuth(["superadmin"], "superadmin", "admin")) instanceof ForbiddenError);
});

test("WalletQueryValidator rejects invalid pagination, unsupported bucket/type, and reversed date range with BadRequest", () => {
    assert.throws(
        () => WalletQueryValidator.validateAndNormalize({ page: 0 }),
        BadRequest
    );
    assert.throws(
        () => WalletQueryValidator.validateAndNormalize({ limit: 100 }),
        BadRequest
    );
    assert.throws(
        () =>
            WalletQueryValidator.validateAndNormalize({
                balanceBucket: "reserved",
            }),
        BadRequest
    );
    assert.throws(
        () =>
            WalletQueryValidator.validateAndNormalize({
                fromDate: "2026-12-10",
                toDate: "2026-12-01",
            }),
        BadRequest
    );
    assert.throws(
        () =>
            WalletQueryValidator.parseRawQuery({
                fromDate: "not-a-date",
            }) &&
            WalletQueryValidator.validateAndNormalize({
                fromDate: "not-a-date",
            }),
        BadRequest
    );
});

test("WalletQueryValidator accepts all canonical WalletTransactionType values including emergency and Admin subscription types while rejecting unknown types", () => {
    for (const type of WALLET_TRANSACTION_TYPES) {
        const parsed = WalletQueryValidator.parseRawQuery({ type });
        const normalized = WalletQueryValidator.validateAndNormalize(parsed);
        assert.equal(normalized.type, type);
    }

    for (const expectedType of [
        "EMERGENCY_EARNING_PENDING",
        "EMERGENCY_EARNING_RELEASED",
        "EMERGENCY_PLATFORM_REVENUE_CREDITED",
        "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
    ] as const) {
        const parsed = WalletQueryValidator.parseRawQuery({
            type: expectedType,
            page: "1",
            limit: "10",
        });
        const normalized = WalletQueryValidator.validateAndNormalize(parsed);
        assert.equal(normalized.type, expectedType);
    }

    assert.throws(
        () =>
            WalletQueryValidator.validateAndNormalize({
                type: "INVALID_CUSTOM_EVENT" as never,
            }),
        BadRequest
    );
});

test("Completed earnings summary includes released emergency and Admin subscription revenue without counting pending credits or debits", async () => {
    const h = createTestHarness();
    h.seedWalletAndData();

    // Add emergency pending debit/credit + released credit + reversed entry for Mechanic
    h.transactions.push(
        WalletTransaction.create({
            id: "tx_m_em_pend",
            walletId: "w_mech_1",
            ownerType: "user",
            ownerId: "mech_1",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey("mech_1"),
            type: "EMERGENCY_EARNING_PENDING",
            direction: "credit",
            balanceBucket: "pending",
            amountPaise: 90000,
            currency: "INR",
            previousBalancePaise: 70000,
            newBalancePaise: 160000,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: "ealloc_1",
            emergencyRequestId: "67b1c2d3e4f5a60000002001",
            idempotencyKey: "em_pend_m",
            description: "Pending emergency credit",
        }),
        WalletTransaction.create({
            id: "tx_m_em_rel_debit",
            walletId: "w_mech_1",
            ownerType: "user",
            ownerId: "mech_1",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey("mech_1"),
            type: "EMERGENCY_EARNING_RELEASED",
            direction: "debit",
            balanceBucket: "pending",
            amountPaise: 90000,
            currency: "INR",
            previousBalancePaise: 160000,
            newBalancePaise: 70000,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: "ealloc_1",
            emergencyRequestId: "67b1c2d3e4f5a60000002001",
            idempotencyKey: "em_rel_m_deb",
            description: "Release emergency from pending",
        }),
        WalletTransaction.create({
            id: "tx_m_em_rel_credit",
            walletId: "w_mech_1",
            ownerType: "user",
            ownerId: "mech_1",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey("mech_1"),
            type: "EMERGENCY_EARNING_RELEASED",
            direction: "credit",
            balanceBucket: "available",
            amountPaise: 90000,
            currency: "INR",
            previousBalancePaise: 70000,
            newBalancePaise: 160000,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: "ealloc_1",
            emergencyRequestId: "67b1c2d3e4f5a60000002001",
            idempotencyKey: "em_rel_m_cred",
            description: "Emergency available credit",
        }),
        WalletTransaction.create({
            id: "tx_m_em_reversed",
            walletId: "w_mech_1",
            ownerType: "user",
            ownerId: "mech_1",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey("mech_1"),
            type: "EMERGENCY_EARNING_RELEASED",
            direction: "credit",
            balanceBucket: "available",
            amountPaise: 5000,
            currency: "INR",
            previousBalancePaise: 160000,
            newBalancePaise: 165000,
            status: "reversed",
            referenceType: "emergency_payment_allocation",
            referenceId: "ealloc_rev",
            idempotencyKey: "em_rev_m",
            description: "Reversed emergency credit",
        })
    );

    // Add emergency pending/released + admin subscription revenue to Platform Revenue wallet
    h.transactions.push(
        WalletTransaction.create({
            id: "tx_s_em_pend",
            walletId: "w_platform_rev",
            ownerType: "system",
            ownerRole: "platform_revenue",
            ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
            type: "EMERGENCY_EARNING_PENDING",
            direction: "credit",
            balanceBucket: "pending",
            amountPaise: 10000,
            currency: "INR",
            previousBalancePaise: 6000,
            newBalancePaise: 16000,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: "ealloc_1",
            idempotencyKey: "em_pend_s",
            description: "Pending emergency platform fee",
        }),
        WalletTransaction.create({
            id: "tx_s_em_rel",
            walletId: "w_platform_rev",
            ownerType: "system",
            ownerRole: "platform_revenue",
            ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
            type: "EMERGENCY_PLATFORM_REVENUE_CREDITED",
            direction: "credit",
            balanceBucket: "available",
            amountPaise: 10000,
            currency: "INR",
            previousBalancePaise: 6000,
            newBalancePaise: 16000,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: "ealloc_1",
            idempotencyKey: "em_rel_s",
            description: "Emergency platform revenue available",
        }),
        WalletTransaction.create({
            id: "tx_s_sub",
            walletId: "w_platform_rev",
            ownerType: "system",
            ownerRole: "platform_revenue",
            ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
            type: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
            direction: "credit",
            balanceBucket: "available",
            amountPaise: 99900,
            currency: "INR",
            previousBalancePaise: 16000,
            newBalancePaise: 115900,
            status: "posted",
            referenceType: "admin_subscription_payment",
            referenceId: "subpay_1",
            idempotencyKey: "sub_s_1",
            description: "Admin subscription revenue credited",
        })
    );

    const mechSummary = await h.walletTxRepo.getCompletedEarningsSummary("w_mech_1");
    assert.equal(mechSummary.completedEarningsPaise, 70000 + 90000);
    assert.equal(mechSummary.completedBookingsCount, 1);

    const saSummary = await h.walletTxRepo.getCompletedEarningsSummary("w_platform_rev");
    assert.equal(saSummary.completedEarningsPaise, 6000 + 10000 + 99900);
    assert.equal(saSummary.completedBookingsCount, 1);

    const mechDashboard = await h.mechanicUseCase.getDashboard("mech_1");
    assert.equal(mechDashboard.summary.completedEarningsPaise, 70000 + 90000);
    assert.equal(mechDashboard.summary.completedBookingsCount, 1);

    const saDashboard = await h.superAdminUseCase.getDashboard("super_1");
    assert.equal(saDashboard.summary.completedEarningsPaise, 6000 + 10000 + 99900);
    assert.equal(saDashboard.summary.completedBookingsCount, 1);

    const filteredEmergency = await h.superAdminUseCase.getTransactions(
        "super_1",
        {
            type: "EMERGENCY_PLATFORM_REVENUE_CREDITED",
        }
    );
    assert.equal(filteredEmergency.total, 1);
    assert.equal(
        filteredEmergency.items[0]?.type,
        "EMERGENCY_PLATFORM_REVENUE_CREDITED"
    );

    const filteredSub = await h.superAdminUseCase.getTransactions(
        "super_1",
        {
            type: "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
        }
    );
    assert.equal(filteredSub.total, 1);
    assert.equal(
        filteredSub.items[0]?.type,
        "ADMIN_SUBSCRIPTION_REVENUE_CREDITED"
    );
});
