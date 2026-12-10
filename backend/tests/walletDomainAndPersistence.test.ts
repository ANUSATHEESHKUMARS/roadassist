import test from "node:test";
import assert from "node:assert/strict";

import { DomainError } from "../src/domain/errors/DomainError.js";
import {
    buildUserWalletOwnerKey,
    Wallet,
} from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import { PaymentAllocation } from "../src/domain/User/entities/PaymentAllocation.js";
import type {
    FindOrCreateWalletInput,
    IWalletRepository,
    WalletReleaseMutationResult,
    WalletReserveMutationResult,
    WalletRestoreMutationResult,
    WalletSingleBucketMutationResult,
} from "../src/domain/repositories/IWalletRepository.js";
import type {
    FindWalletTransactionsCriteria,
    IWalletTransactionRepository,
    WalletBucketReconciliationTotals,
} from "../src/domain/repositories/IWalletTransactionRepository.js";
import type {
    WalletOwnerRole,
    WalletReferenceType,
} from "../src/domain/User/Types/WalletTypes.js";
import {
    getScheduledAllocationPaiseBreakdown,
    getWalletOwnerKeysForScheduledAllocation,
    getWithdrawalLimitsPaise,
    inrToPaise,
    paiseToInr,
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../src/application/constants/walletConfig.js";
import { PaymentMapper } from "../src/application/mappers/PaymentMapper.js";
import { WalletMapper } from "../src/application/mappers/WalletMapper.js";
import type { IPaymentAllocationDocument } from "../src/infrastructure/databases/models/PaymentAllocationModel.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { WalletTransactionModel } from "../src/infrastructure/databases/models/WalletTransactionModel.js";

class InMemoryTransactionalStore {
    wallets = new Map<string, Wallet>();
    txs: WalletTransaction[] = [];
    seq = 1;

    clone(): InMemoryTransactionalStore {
        const copy = new InMemoryTransactionalStore();
        copy.seq = this.seq;
        for (const [k, v] of this.wallets.entries()) {
            copy.wallets.set(k, Wallet.create(v.toObject()));
        }
        copy.txs = this.txs.map((t) => WalletTransaction.create(t.toObject()));
        return copy;
    }

    restore(snapshot: InMemoryTransactionalStore) {
        this.wallets = snapshot.wallets;
        this.txs = snapshot.txs;
        this.seq = snapshot.seq;
    }
}

class InMemoryTransactionManager implements ITransactionManager {
    constructor(private readonly store: InMemoryTransactionalStore) {}

    async execute<T>(
        operation: (transaction: ITransactionContext) => Promise<T>
    ): Promise<T> {
        const snapshot = this.store.clone();
        try {
            return await operation({} as ITransactionContext);
        } catch (error) {
            this.store.restore(snapshot);
            throw error;
        }
    }
}

function createInMemoryWalletRepo(
    store: InMemoryTransactionalStore
): IWalletRepository {
    const findWalletByOwner = (role: WalletOwnerRole, key: string) => {
        for (const w of store.wallets.values()) {
            if (w.ownerRole === role && w.ownerKey === key) return w;
        }
        return null;
    };

    return {
        async findOrCreateWallet(input: FindOrCreateWalletInput) {
            const existing = findWalletByOwner(
                input.ownerRole,
                input.ownerKey.trim()
            );
            if (existing) return existing;

            const id = `wal_${store.seq++}`;
            const created = Wallet.create({
                id,
                ownerType: input.ownerType,
                ownerRole: input.ownerRole,
                ownerKey: input.ownerKey,
                currency: "INR",
                isWithdrawable: input.isWithdrawable,
                pendingBalancePaise: 0,
                availableBalancePaise: 0,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 0,
                ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
            });
            store.wallets.set(id, created);
            return created;
        },
        async findById(walletId) {
            return store.wallets.get(walletId) ?? null;
        },
        async findByOwner(role, ownerKey) {
            return findWalletByOwner(role, ownerKey.trim());
        },
        async creditPendingBalance(
            walletId,
            amountPaise
        ): Promise<WalletSingleBucketMutationResult> {
            const current = store.wallets.get(walletId);
            if (!current) throw new Error("Wallet not found");
            const props = current.toObject();
            const updated = Wallet.create({
                ...props,
                pendingBalancePaise: props.pendingBalancePaise + amountPaise,
                totalEarningsPaise: props.totalEarningsPaise + amountPaise,
            });
            store.wallets.set(walletId, updated);
            return {
                wallet: updated,
                previousBalancePaise: props.pendingBalancePaise,
                newBalancePaise: updated.pendingBalancePaise,
            };
        },
        async releasePendingToAvailable(
            walletId,
            amountPaise
        ): Promise<WalletReleaseMutationResult | null> {
            const current = store.wallets.get(walletId);
            if (!current || current.pendingBalancePaise < amountPaise) {
                return null;
            }
            const props = current.toObject();
            const updated = Wallet.create({
                ...props,
                pendingBalancePaise: props.pendingBalancePaise - amountPaise,
                availableBalancePaise: props.availableBalancePaise + amountPaise,
            });
            store.wallets.set(walletId, updated);
            return {
                wallet: updated,
                pendingBeforePaise: props.pendingBalancePaise,
                pendingAfterPaise: updated.pendingBalancePaise,
                availableBeforePaise: props.availableBalancePaise,
                availableAfterPaise: updated.availableBalancePaise,
            };
        },
        async creditAvailableBalance(
            walletId,
            amountPaise
        ): Promise<WalletSingleBucketMutationResult> {
            const current = store.wallets.get(walletId);
            if (!current) throw new Error("Wallet not found");
            const props = current.toObject();
            const updated = Wallet.create({
                ...props,
                availableBalancePaise: props.availableBalancePaise + amountPaise,
                totalEarningsPaise: props.totalEarningsPaise + amountPaise,
            });
            store.wallets.set(walletId, updated);
            return {
                wallet: updated,
                previousBalancePaise: props.availableBalancePaise,
                newBalancePaise: updated.availableBalancePaise,
            };
        },
        async reserveAvailableBalance(
            walletId,
            amountPaise
        ): Promise<WalletReserveMutationResult | null> {
            const current = store.wallets.get(walletId);
            if (
                !current ||
                !current.isWithdrawable ||
                current.availableBalancePaise < amountPaise
            ) {
                return null;
            }
            const props = current.toObject();
            const updated = Wallet.create({
                ...props,
                availableBalancePaise: props.availableBalancePaise - amountPaise,
                reservedBalancePaise: props.reservedBalancePaise + amountPaise,
            });
            store.wallets.set(walletId, updated);
            return {
                wallet: updated,
                availableBeforePaise: props.availableBalancePaise,
                availableAfterPaise: updated.availableBalancePaise,
                reservedBeforePaise: props.reservedBalancePaise,
                reservedAfterPaise: updated.reservedBalancePaise,
            };
        },
        async releaseReservedToAvailable(
            walletId,
            amountPaise
        ): Promise<WalletRestoreMutationResult | null> {
            const current = store.wallets.get(walletId);
            if (!current || current.reservedBalancePaise < amountPaise) {
                return null;
            }
            const props = current.toObject();
            const updated = Wallet.create({
                ...props,
                reservedBalancePaise: props.reservedBalancePaise - amountPaise,
                availableBalancePaise: props.availableBalancePaise + amountPaise,
            });
            store.wallets.set(walletId, updated);
            return {
                wallet: updated,
                reservedBeforePaise: props.reservedBalancePaise,
                reservedAfterPaise: updated.reservedBalancePaise,
                availableBeforePaise: props.availableBalancePaise,
                availableAfterPaise: updated.availableBalancePaise,
            };
        },
        async markReservedAsWithdrawn(
            walletId,
            amountPaise
        ): Promise<WalletSingleBucketMutationResult | null> {
            const current = store.wallets.get(walletId);
            if (!current || current.reservedBalancePaise < amountPaise) {
                return null;
            }
            const props = current.toObject();
            const updated = Wallet.create({
                ...props,
                reservedBalancePaise: props.reservedBalancePaise - amountPaise,
                totalWithdrawnPaise: props.totalWithdrawnPaise + amountPaise,
            });
            store.wallets.set(walletId, updated);
            return {
                wallet: updated,
                previousBalancePaise: props.reservedBalancePaise,
                newBalancePaise: updated.reservedBalancePaise,
            };
        },
    };
}

function createInMemoryWalletTxRepo(
    store: InMemoryTransactionalStore
): IWalletTransactionRepository {
    return {
        async createEntry(entry) {
            if (
                store.txs.some(
                    (t) => t.idempotencyKey === entry.idempotencyKey
                )
            ) {
                throw new ConflictError(
                    "Duplicate wallet transaction idempotency key",
                    "DUPLICATE_WALLET_TRANSACTION"
                );
            }
            const saved = WalletTransaction.create({
                ...entry.toObject(),
                id: `wtx_${store.seq++}`,
                createdAt: new Date(),
            });
            store.txs.push(saved);
            return saved;
        },
        async findByIdempotencyKey(key) {
            return (
                store.txs.find((t) => t.idempotencyKey === key.trim()) ?? null
            );
        },
        async findByWalletId(criteria: FindWalletTransactionsCriteria) {
            let items = store.txs.filter(
                (t) => t.walletId === criteria.walletId
            );
            if (criteria.type) {
                items = items.filter((t) => t.type === criteria.type);
            }
            if (criteria.direction) {
                items = items.filter((t) => t.direction === criteria.direction);
            }
            if (criteria.referenceType) {
                items = items.filter(
                    (t) => t.referenceType === criteria.referenceType
                );
            }
            const total = items.length;
            const start = (criteria.page - 1) * criteria.limit;
            return {
                items: items.slice(start, start + criteria.limit),
                total,
            };
        },
        async findByReference(
            referenceType: WalletReferenceType,
            referenceId: string
        ) {
            return store.txs.filter(
                (t) =>
                    t.referenceType === referenceType &&
                    t.referenceId === referenceId
            );
        },
        async summarizeByWalletId(
            walletId: string
        ): Promise<WalletBucketReconciliationTotals> {
            const totals: WalletBucketReconciliationTotals = {
                pendingNetPaise: 0,
                availableNetPaise: 0,
                reservedNetPaise: 0,
            };
            for (const tx of store.txs) {
                if (tx.walletId !== walletId || tx.status !== "posted") continue;
                const delta =
                    tx.direction === "credit" ? tx.amountPaise : -tx.amountPaise;
                if (tx.balanceBucket === "pending") {
                    totals.pendingNetPaise += delta;
                } else if (tx.balanceBucket === "available") {
                    totals.availableNetPaise += delta;
                } else if (tx.balanceBucket === "reserved") {
                    totals.reservedNetPaise += delta;
                }
            }
            return totals;
        },
    };
}

test("Wallet rejects negative or floating-point paise balances and invalid ownership", () => {
    assert.throws(
        () =>
            Wallet.create({
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey("mech-1"),
                currency: "INR",
                isWithdrawable: true,
                pendingBalancePaise: -1,
                availableBalancePaise: 0,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 0,
            }),
        DomainError
    );

    assert.throws(
        () =>
            Wallet.create({
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey("mech-1"),
                currency: "INR",
                isWithdrawable: true,
                pendingBalancePaise: 700.5,
                availableBalancePaise: 0,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 0,
            }),
        DomainError
    );

    assert.throws(
        () =>
            Wallet.create({
                ownerType: "user",
                ownerRole: "mechanic",
                ownerKey: "USER:missing",
                currency: "INR",
                isWithdrawable: true,
                pendingBalancePaise: 0,
                availableBalancePaise: 0,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 0,
            }),
        DomainError
    );

    assert.throws(
        () =>
            Wallet.create({
                ownerType: "system",
                ownerId: "unexpected-user-id",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                currency: "INR",
                isWithdrawable: false,
                pendingBalancePaise: 0,
                availableBalancePaise: 6000,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: 6000,
            }),
        DomainError
    );

    const platformWallet = Wallet.create({
        id: "w-plat",
        ownerType: "system",
        ownerRole: "platform_revenue",
        ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
        currency: "INR",
        isWithdrawable: false,
        pendingBalancePaise: 0,
        availableBalancePaise: 6000,
        reservedBalancePaise: 0,
        totalWithdrawnPaise: 0,
        totalEarningsPaise: 6000,
    });
    assert.equal(platformWallet.canWithdraw(1000), false);
    assert.throws(
        () => platformWallet.assertCanReserveWithdrawal(1000),
        /not eligible for external withdrawals/
    );
});

test("walletConfig converts scheduled ₹800 breakdown into exact integer paise and reads configurable limits", () => {
    assert.equal(inrToPaise(800), 80000);
    assert.equal(inrToPaise(700), 70000);
    assert.equal(inrToPaise(40), 4000);
    assert.equal(inrToPaise(60), 6000);
    assert.equal(paiseToInr(70000), 700);
    assert.throws(() => inrToPaise(-10), DomainError);

    const allocation = PaymentAllocation.create({
        id: "alloc-1",
        paymentId: "pay-1",
        bookingId: "bk-1",
        mechanicId: "mech-1",
        totalAmount: 800,
        superAdminShare: 60,
        adminShare: 40,
        mechanicShare: 700,
        currency: "INR",
        status: "allocated",
        settlementStatus: "pending",
    });

    const paise = getScheduledAllocationPaiseBreakdown(allocation);
    assert.deepEqual(paise, {
        totalPaise: 80000,
        mechanicPaise: 70000,
        adminPaise: 4000,
        platformRevenuePaise: 6000,
    });

    const keys = getWalletOwnerKeysForScheduledAllocation("mech-1");
    assert.equal(keys.mechanicOwnerKey, "USER:mech-1");
    assert.equal(keys.adminPoolOwnerKey, SYSTEM_ADMIN_POOL_OWNER_KEY);
    assert.equal(keys.platformRevenueOwnerKey, SYSTEM_PLATFORM_REVENUE_OWNER_KEY);

    const defaults = getWithdrawalLimitsPaise();
    assert.equal(defaults.minPaise, 10000);
    assert.equal(defaults.maxPaise, 5000000);
});

test("WalletTransaction enforces positive integer paise and exact bucket arithmetic", () => {
    assert.throws(
        () =>
            WalletTransaction.create({
                walletId: "wal_1",
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: "USER:mech-1",
                type: "BOOKING_EARNING_PENDING",
                direction: "credit",
                balanceBucket: "pending",
                amountPaise: 0,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 0,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc-1",
                idempotencyKey: "k-zero",
                description: "Zero check",
            }),
        DomainError
    );

    assert.throws(
        () =>
            WalletTransaction.create({
                walletId: "wal_1",
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: "USER:mech-1",
                type: "BOOKING_EARNING_RELEASED",
                direction: "debit",
                balanceBucket: "pending",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: 70000,
                newBalancePaise: 1000,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc-1",
                idempotencyKey: "k-mismatch",
                description: "Arithmetic mismatch check",
            }),
        DomainError
    );
});

test("Paired ledger entries, idempotency, insufficient balance guard, reconciliation, and transaction rollback", async () => {
    const store = new InMemoryTransactionalStore();
    const txManager = new InMemoryTransactionManager(store);
    const walletRepo = createInMemoryWalletRepo(store);
    const txRepo = createInMemoryWalletTxRepo(store);

    const wallet = await walletRepo.findOrCreateWallet({
        ownerType: "user",
        ownerId: "mech-1",
        ownerRole: "mechanic",
        ownerKey: buildUserWalletOwnerKey("mech-1"),
        isWithdrawable: true,
    });
    const duplicate = await walletRepo.findOrCreateWallet({
        ownerType: "user",
        ownerId: "mech-1",
        ownerRole: "mechanic",
        ownerKey: buildUserWalletOwnerKey("mech-1"),
        isWithdrawable: true,
    });
    assert.equal(wallet.id, duplicate.id);

    await txManager.execute(async (tx) => {
        const credit = await walletRepo.creditPendingBalance(
            wallet.id!,
            70000,
            tx
        );
        await txRepo.createEntry(
            WalletTransaction.create({
                walletId: wallet.id!,
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: wallet.ownerKey,
                type: "BOOKING_EARNING_PENDING",
                direction: "credit",
                balanceBucket: "pending",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: credit.previousBalancePaise,
                newBalancePaise: credit.newBalancePaise,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc-1",
                allocationId: "alloc-1",
                bookingId: "bk-1",
                idempotencyKey: "booking_pending:alloc-1:USER:mech-1:pending",
                description: "Scheduled booking ₹700 pending credit",
            }),
            tx
        );
    });

    await assert.rejects(
        () =>
            txRepo.createEntry(
                WalletTransaction.create({
                    walletId: wallet.id!,
                    ownerType: "user",
                    ownerId: "mech-1",
                    ownerRole: "mechanic",
                    ownerKey: wallet.ownerKey,
                    type: "BOOKING_EARNING_PENDING",
                    direction: "credit",
                    balanceBucket: "pending",
                    amountPaise: 70000,
                    currency: "INR",
                    previousBalancePaise: 70000,
                    newBalancePaise: 140000,
                    status: "posted",
                    referenceType: "payment_allocation",
                    referenceId: "alloc-1",
                    idempotencyKey: "booking_pending:alloc-1:USER:mech-1:pending",
                    description: "Duplicate key rejection",
                })
            ),
        ConflictError
    );

    await txManager.execute(async (tx) => {
        const rel = await walletRepo.releasePendingToAvailable(
            wallet.id!,
            70000,
            tx
        );
        assert.ok(rel);

        await txRepo.createEntry(
            WalletTransaction.create({
                walletId: wallet.id!,
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: wallet.ownerKey,
                type: "BOOKING_EARNING_RELEASED",
                direction: "debit",
                balanceBucket: "pending",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: rel.pendingBeforePaise,
                newBalancePaise: rel.pendingAfterPaise,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc-1",
                allocationId: "alloc-1",
                bookingId: "bk-1",
                idempotencyKey: "booking_release:alloc-1:USER:mech-1:pending",
                description: "Release ₹700 from pending bucket",
            }),
            tx
        );

        await txRepo.createEntry(
            WalletTransaction.create({
                walletId: wallet.id!,
                ownerType: "user",
                ownerId: "mech-1",
                ownerRole: "mechanic",
                ownerKey: wallet.ownerKey,
                type: "BOOKING_EARNING_RELEASED",
                direction: "credit",
                balanceBucket: "available",
                amountPaise: 70000,
                currency: "INR",
                previousBalancePaise: rel.availableBeforePaise,
                newBalancePaise: rel.availableAfterPaise,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: "alloc-1",
                allocationId: "alloc-1",
                bookingId: "bk-1",
                idempotencyKey: "booking_release:alloc-1:USER:mech-1:available",
                description: "Credit ₹700 to available bucket",
            }),
            tx
        );
    });

    const overReserve = await walletRepo.reserveAvailableBalance(
        wallet.id!,
        80000
    );
    assert.equal(overReserve, null);

    await assert.rejects(
        () =>
            txManager.execute(async (tx) => {
                await walletRepo.reserveAvailableBalance(wallet.id!, 50000, tx);
                throw new Error("Simulated ledger failure after wallet update");
            }),
        /Simulated ledger failure/
    );

    const postRollback = await walletRepo.findById(wallet.id!);
    assert.equal(postRollback?.pendingBalancePaise, 0);
    assert.equal(postRollback?.availableBalancePaise, 70000);
    assert.equal(postRollback?.reservedBalancePaise, 0);

    const reconciled = await txRepo.summarizeByWalletId(wallet.id!);
    assert.deepEqual(reconciled, {
        pendingNetPaise: 0,
        availableNetPaise: 70000,
        reservedNetPaise: 0,
    });
});

test("PaymentAllocation backward compatibility preserves status: allocated when settlementStatus is absent", () => {
    const legacyDoc = {
        _id: { toString: () => "alloc-legacy" },
        paymentId: { toString: () => "pay-legacy" },
        bookingId: { toString: () => "bk-legacy" },
        mechanicId: { toString: () => "mech-legacy" },
        totalAmount: 800,
        superAdminShare: 60,
        adminShare: 40,
        mechanicShare: 700,
        currency: "INR",
        status: "allocated",
        allocatedAt: new Date("2026-10-01T10:00:00.000Z"),
        createdAt: new Date("2026-10-01T10:00:00.000Z"),
        updatedAt: new Date("2026-10-01T10:00:00.000Z"),
    } as unknown as IPaymentAllocationDocument;

    const domainAlloc = PaymentMapper.allocationToDomain(legacyDoc);
    assert.equal(domainAlloc.status, "allocated");
    assert.equal(domainAlloc.settlementStatus, undefined);
    assert.equal(domainAlloc.mechanicShare, 700);
});

test("WalletModel, WalletTransactionModel immutability hooks, and WalletMapper schema checks", async () => {
    const sampleTxDoc = {
        _id: { toString: () => "tx-1" },
        walletId: { toString: () => "507f1f77bcf86cd799439011" },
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
        referenceId: "alloc-1",
        idempotencyKey: "booking_pending:alloc-1:SYSTEM:ADMIN_POOL:pending",
        description: "Central Admin Pool pending commission",
        createdAt: new Date(),
    };

    const mappedTx = WalletMapper.toTransactionDomain(
        sampleTxDoc as unknown as Parameters<
            typeof WalletMapper.toTransactionDomain
        >[0]
    );
    assert.equal(mappedTx.ownerRole, "admin");
    assert.equal(mappedTx.amountPaise, 4000);

    await assert.rejects(
        () => WalletTransactionModel.updateOne({ _id: "tx-1" }, { amountPaise: 1 }).exec(),
        /immutable/
    );
    await assert.rejects(
        () => WalletTransactionModel.deleteOne({ _id: "tx-1" }).exec(),
        /immutable/
    );
});

