import test from "node:test";
import assert from "node:assert/strict";

import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../src/application/constants/walletConfig.js";
import { CompleteMechanicBookingUseCase } from "../src/application/useCase/booking/CompleteMechanicBookingUseCase.js";
import { Booking, type BookingProps } from "../src/domain/User/entities/Booking.js";
import { Payment, type PaymentProps } from "../src/domain/User/entities/Payment.js";
import { PaymentAllocation } from "../src/domain/User/entities/PaymentAllocation.js";
import { Wallet } from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import type {
    AllocationSettlementStatus,
    BookingStatus,
    PaymentStatus,
} from "../src/domain/User/Types/BookingTypes.js";
import type {
    WalletOwnerRole,
    WalletReferenceType,
} from "../src/domain/User/Types/WalletTypes.js";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.js";
import type {
    IPaymentAllocationSettlementRepository,
    IPaymentRepository,
} from "../src/domain/repositories/IPaymentRepository.js";
import type {
    FindOrCreateWalletInput,
    IWalletRepository,
} from "../src/domain/repositories/IWalletRepository.js";
import type {
    FindWalletTransactionsCriteria,
    IWalletTransactionRepository,
} from "../src/domain/repositories/IWalletTransactionRepository.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";

class InMemoryStage4Store {
    bookings = new Map<string, Booking>();
    payments = new Map<string, Payment>();
    allocations = new Map<string, PaymentAllocation>();
    wallets = new Map<string, Wallet>();
    txs: WalletTransaction[] = [];
    seq = 1;

    clone(): InMemoryStage4Store {
        const copy = new InMemoryStage4Store();
        copy.seq = this.seq;
        for (const [k, v] of this.bookings.entries()) {
            copy.bookings.set(k, Booking.create(v.toObject()));
        }
        for (const [k, v] of this.payments.entries()) {
            copy.payments.set(k, Payment.create(v.toObject()));
        }
        for (const [k, v] of this.allocations.entries()) {
            copy.allocations.set(k, PaymentAllocation.create(v.toObject()));
        }
        for (const [k, v] of this.wallets.entries()) {
            copy.wallets.set(k, Wallet.create(v.toObject()));
        }
        copy.txs = this.txs.map((t) =>
            typeof (t as { toObject?: () => unknown }).toObject === "function"
                ? WalletTransaction.create(t.toObject())
                : ({ ...t } as unknown as WalletTransaction)
        );
        return copy;
    }

    restore(snapshot: InMemoryStage4Store) {
        this.bookings = snapshot.bookings;
        this.payments = snapshot.payments;
        this.allocations = snapshot.allocations;
        this.wallets = snapshot.wallets;
        this.txs = snapshot.txs;
        this.seq = snapshot.seq;
    }
}

class SerializedInMemoryTxManager implements ITransactionManager {
    private queue: Promise<void> = Promise.resolve();

    constructor(private readonly store: InMemoryStage4Store) {}

    async execute<T>(
        operation: (transaction: ITransactionContext) => Promise<T>
    ): Promise<T> {
        let release!: () => void;
        const prev = this.queue;
        this.queue = new Promise<void>((resolve) => {
            release = resolve;
        });
        await prev;

        const snapshot = this.store.clone();
        try {
            return await operation({} as ITransactionContext);
        } catch (error) {
            this.store.restore(snapshot);
            throw error;
        } finally {
            release();
        }
    }
}

function createStage4Harness(options?: {
    failOnReleaseCall?: number;
    failOnLedgerInsertCall?: number;
}) {
    const store = new InMemoryStage4Store();
    const txManager = new SerializedInMemoryTxManager(store);
    let releaseCallCount = 0;
    let ledgerCreateCallCount = 0;

    const bookingRepo: IBookingRepository = {
        async create(b) {
            const saved = Booking.create({
                ...b.toObject(),
                id: b.id ?? `bk_${store.seq++}`,
            });
            store.bookings.set(saved.id!, saved);
            return saved;
        },
        async findById(id) {
            return store.bookings.get(id) ?? null;
        },
        async findByIdAndUserId(id, uid) {
            const b = store.bookings.get(id);
            return b && b.userId === uid ? b : null;
        },
        async findByUserId() {
            return [];
        },
        async countByUserId() {
            return 0;
        },
        async findByMechanicId() {
            return [];
        },
        async findMechanicBookings() {
            return { bookings: [], total: 0 };
        },
        async getMechanicBookingCounts() {
            return {
                total: 0,
                upcoming: 0,
                today: 0,
                inProgress: 0,
                completed: 0,
                cancelled: 0,
            };
        },
        async findInProgressMechanicIds() {
            return new Set();
        },
        async findConflictingBooking() {
            return null;
        },
        async findConflictingMechanicIds() {
            return new Set();
        },
        async findActiveScheduledBookingsByMechanic() {
            return [];
        },
        async updateStatus(
            bookingId: string,
            status: BookingStatus,
            additionalFields?: Partial<BookingProps>,
            expectedStatuses?: BookingStatus[]
        ) {
            const current = store.bookings.get(bookingId);
            if (!current) return null;
            if (expectedStatuses && !expectedStatuses.includes(current.status)) {
                return null;
            }
            const updated = Booking.create({
                ...current.toObject(),
                ...additionalFields,
                status,
            });
            store.bookings.set(bookingId, updated);
            return updated;
        },
        async attachPaymentId(bookingId, paymentId) {
            const current = store.bookings.get(bookingId);
            if (!current) return null;
            const updated = Booking.create({ ...current.toObject(), paymentId });
            store.bookings.set(bookingId, updated);
            return updated;
        },
        async expireStaleReservations() {
            return 0;
        },
    };

    const paymentRepo: IPaymentRepository &
        IPaymentAllocationSettlementRepository = {
        async create(p) {
            const saved = Payment.create({
                ...p.toObject(),
                id: p.id ?? `pay_${store.seq++}`,
            });
            store.payments.set(saved.id!, saved);
            return saved;
        },
        async findById(id) {
            return store.payments.get(id) ?? null;
        },
        async findByBookingId(bookingId) {
            for (const p of store.payments.values()) {
                if (p.bookingId === bookingId) return p;
            }
            return null;
        },
        async findLatestByBookingId(bookingId) {
            const matching = [...store.payments.values()].filter(
                (p) => p.bookingId === bookingId
            );
            return matching[matching.length - 1] ?? null;
        },
        async findLatestByBookingIds() {
            return new Map();
        },
        async findByRazorpayOrderId(orderId) {
            for (const p of store.payments.values()) {
                if (p.razorpayOrderId === orderId) return p;
            }
            return null;
        },
        async findByRazorpayPaymentId(rzpPayId) {
            for (const p of store.payments.values()) {
                if (p.razorpayPaymentId === rzpPayId) return p;
            }
            return null;
        },
        async findByIdempotencyKey(k) {
            for (const p of store.payments.values()) {
                if (p.idempotencyKey === k) return p;
            }
            return null;
        },
        async updateStatus(
            paymentId: string,
            status: PaymentStatus,
            fields?: Partial<PaymentProps>,
            expected?: PaymentStatus[]
        ) {
            const current = store.payments.get(paymentId);
            if (!current) return null;
            if (expected && !expected.includes(current.status)) return null;
            const updated = Payment.create({
                ...current.toObject(),
                ...fields,
                status,
            });
            store.payments.set(paymentId, updated);
            return updated;
        },
        async createAllocation(alloc) {
            const saved = PaymentAllocation.create({
                ...alloc.toObject(),
                id: alloc.id ?? `alloc_${store.seq++}`,
            });
            store.allocations.set(saved.id!, saved);
            return saved;
        },
        async findAllocationByBookingId(bookingId) {
            for (const alloc of store.allocations.values()) {
                if (alloc.bookingId === bookingId) return alloc;
            }
            return null;
        },
        async findAllocationByPaymentId(paymentId) {
            for (const alloc of store.allocations.values()) {
                if (alloc.paymentId === paymentId) return alloc;
            }
            return null;
        },
        async updateAllocationSettlementStatus(
            allocationId: string,
            settlementStatus: AllocationSettlementStatus,
            fields?: { settledAt?: Date },
            expectedStatuses?: AllocationSettlementStatus[]
        ) {
            const current = store.allocations.get(allocationId);
            if (!current) return null;
            if (
                expectedStatuses &&
                (current.settlementStatus === undefined ||
                    !expectedStatuses.includes(current.settlementStatus))
            ) {
                return null;
            }
            const updated = PaymentAllocation.create({
                ...current.toObject(),
                settlementStatus,
                ...(fields?.settledAt !== undefined
                    ? { settledAt: fields.settledAt }
                    : {}),
            });
            store.allocations.set(allocationId, updated);
            return updated;
        },
    };

    const walletRepo: IWalletRepository = {
        async findOrCreateWallet(input: FindOrCreateWalletInput) {
            for (const w of store.wallets.values()) {
                if (
                    w.ownerRole === input.ownerRole &&
                    w.ownerKey === input.ownerKey.trim()
                ) {
                    return w;
                }
            }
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
                ...(input.ownerId !== undefined
                    ? { ownerId: input.ownerId }
                    : {}),
            });
            store.wallets.set(id, created);
            return created;
        },
        async findById(walletId) {
            return store.wallets.get(walletId) ?? null;
        },
        async findByOwner(role: WalletOwnerRole, key: string) {
            for (const w of store.wallets.values()) {
                if (w.ownerRole === role && w.ownerKey === key.trim()) return w;
            }
            return null;
        },
        async creditPendingBalance(walletId, amountPaise) {
            const current = store.wallets.get(walletId);
            if (!current) throw new Error("Wallet missing");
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
        async releasePendingToAvailable(walletId, amountPaise) {
            assert.ok(amountPaise > 0, "releasePendingToAvailable called with <= 0");
            releaseCallCount++;
            if (
                options?.failOnReleaseCall !== undefined &&
                releaseCallCount === options.failOnReleaseCall
            ) {
                throw new Error("Simulated wallet release failure");
            }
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
                pendingBeforePaise: walletAfterOffset(updated.pendingBalancePaise, amountPaise),
                pendingAfterPaise: updated.pendingBalancePaise,
                availableBeforePaise: walletAfterOffset(updated.availableBalancePaise, -amountPaise),
                availableAfterPaise: updated.availableBalancePaise,
            };
        },
        async creditAvailableBalance() {
            throw new Error("Unused");
        },
        async reserveAvailableBalance() {
            return null;
        },
        async releaseReservedToAvailable() {
            return null;
        },
        async markReservedAsWithdrawn() {
            return null;
        },
    };

    function walletAfterOffset(val: number, delta: number): number {
        return val + delta;
    }

    const walletTxRepo: IWalletTransactionRepository = {
        async createEntry(entry) {
            ledgerCreateCallCount++;
            if (
                options?.failOnLedgerInsertCall !== undefined &&
                ledgerCreateCallCount === options.failOnLedgerInsertCall
            ) {
                throw new Error("Simulated ledger insert failure");
            }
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
            const items = store.txs.filter(
                (t) => t.walletId === criteria.walletId
            );
            return { items, total: items.length };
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
        async summarizeByWalletId(walletId) {
            let pendingNetPaise = 0;
            let availableNetPaise = 0;
            let reservedNetPaise = 0;
            for (const t of store.txs) {
                if (t.walletId !== walletId || t.status !== "posted") continue;
                const d = t.direction === "credit" ? t.amountPaise : -t.amountPaise;
                if (t.balanceBucket === "pending") pendingNetPaise += d;
                else if (t.balanceBucket === "available") availableNetPaise += d;
                else if (t.balanceBucket === "reserved") reservedNetPaise += d;
            }
            return { pendingNetPaise, availableNetPaise, reservedNetPaise };
        },
    };

    const completeUseCase = new CompleteMechanicBookingUseCase(
        bookingRepo,
        paymentRepo,
        paymentRepo,
        walletRepo,
        walletTxRepo,
        txManager
    );

    const seedCompletedStage3State = async (overrides?: {
        bookingId?: string;
        mechanicId?: string;
        bookingStatus?: BookingStatus;
        bookingType?: "scheduled" | "emergency";
        paymentBookingId?: string;
        paymentStatus?: PaymentStatus;
        paymentCurrency?: string;
        paymentAmountPaise?: number;
        allocationBookingId?: string;
        allocationPaymentId?: string;
        allocationMechanicId?: string;
        allocationStatus?: "pending" | "allocated" | "reversed";
        allocationSettlementStatus?: AllocationSettlementStatus;
        allocationCurrency?: string;
        allocationShares?: {
            total: number;
            mechanic: number;
            admin: number;
            platform: number;
        };
        initialPendingOverrides?: {
            mechanicPending?: number;
            mechanicAvailable?: number;
            adminPending?: number;
            platformPending?: number;
        };
        platformIsWithdrawable?: boolean;
        mechanicIsWithdrawable?: boolean;
        skipPendingLedgerForKey?: string;
        corruptPendingSnapshotForKey?: string;
        omitWalletKey?: string;
    }) => {
        const bookingId = overrides?.bookingId ?? "bk_1";
        const mechanicId = overrides?.mechanicId ?? "mech_1";
        const shares = overrides?.allocationShares ?? {
            total: 800,
            mechanic: 700,
            admin: 40,
            platform: 60,
        };

        const booking = await bookingRepo.create(
            Booking.create({
                id: bookingId,
                userId: "cust_1",
                vehicleId: "veh_1",
                mechanicId,
                bookingType: overrides?.bookingType ?? "scheduled",
                serviceType: "General Service",
                serviceAddress: "MG Road",
                scheduledDate: new Date(),
                slot: "morning",
                bookingAmount: 800,
                status: overrides?.bookingStatus ?? "in_progress",
                confirmedAt: new Date(),
                startedAt: new Date(),
            })
        );

        const payment = await paymentRepo.create(
            Payment.create({
                id: "pay_1",
                bookingId: overrides?.paymentBookingId ?? bookingId,
                userId: "cust_1",
                mechanicId,
                amount: shares.total,
                amountPaise:
                    overrides?.paymentAmountPaise ?? Math.round(shares.total * 100),
                currency: overrides?.paymentCurrency ?? "INR",
                razorpayOrderId: "order_1",
                razorpayPaymentId: "pay_rzp_1",
                status: overrides?.paymentStatus ?? "paid",
                idempotencyKey: `${bookingId}:order_1`,
            })
        );

        const alloc = await paymentRepo.createAllocation(
            PaymentAllocation.create({
                id: "alloc_1",
                paymentId: overrides?.allocationPaymentId ?? payment.id!,
                bookingId: overrides?.allocationBookingId ?? bookingId,
                mechanicId: overrides?.allocationMechanicId ?? mechanicId,
                totalAmount: shares.total,
                mechanicShare: shares.mechanic,
                adminShare: shares.admin,
                superAdminShare: shares.platform,
                currency: overrides?.allocationCurrency ?? "INR",
                status: overrides?.allocationStatus ?? "allocated",
                settlementStatus:
                    overrides?.allocationSettlementStatus ??
                    "pending_wallet_credited",
                allocatedAt: new Date(),
            })
        );

        const legs: Array<{
            ownerType: "user" | "system";
            ownerRole: "mechanic" | "admin" | "platform_revenue";
            ownerKey: string;
            ownerId?: string;
            isWithdrawable: boolean;
            paise: number;
            extraPending: number;
            extraAvailable: number;
        }> = [
            {
                ownerType: "user",
                ownerRole: "mechanic",
                ownerKey: `USER:${mechanicId}`,
                ownerId: mechanicId,
                isWithdrawable: overrides?.mechanicIsWithdrawable ?? true,
                paise: Math.round(shares.mechanic * 100),
                extraPending:
                    overrides?.initialPendingOverrides?.mechanicPending ?? 0,
                extraAvailable:
                    overrides?.initialPendingOverrides?.mechanicAvailable ?? 0,
            },
            {
                ownerType: "system",
                ownerRole: "admin",
                ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
                isWithdrawable: true,
                paise: Math.round(shares.admin * 100),
                extraPending: overrides?.initialPendingOverrides?.adminPending ?? 0,
                extraAvailable: 0,
            },
            {
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                isWithdrawable: overrides?.platformIsWithdrawable ?? false,
                paise: Math.round(shares.platform * 100),
                extraPending:
                    overrides?.initialPendingOverrides?.platformPending ?? 0,
                extraAvailable: 0,
            },
        ];

        for (const leg of legs) {
            if (leg.paise <= 0 || overrides?.omitWalletKey === leg.ownerKey) {
                continue;
            }
            const w = Wallet.create({
                id: `wal_${leg.ownerRole}`,
                ownerType: leg.ownerType,
                ownerRole: leg.ownerRole,
                ownerKey: leg.ownerKey,
                currency: "INR",
                isWithdrawable: leg.isWithdrawable,
                pendingBalancePaise: leg.extraPending + leg.paise,
                availableBalancePaise: leg.extraAvailable,
                reservedBalancePaise: 0,
                totalWithdrawnPaise: 0,
                totalEarningsPaise: leg.extraPending + leg.extraAvailable + leg.paise,
                ...(leg.ownerId !== undefined ? { ownerId: leg.ownerId } : {}),
            });
            store.wallets.set(w.id!, w);

            const idempKey = `booking_pending:${alloc.id!}:${leg.ownerKey}:pending`;
            if (overrides?.skipPendingLedgerForKey === leg.ownerKey) {
                continue;
            }

            const prev = leg.extraPending;
            const next =
                overrides?.corruptPendingSnapshotForKey === leg.ownerKey
                    ? prev + leg.paise + 100
                    : prev + leg.paise;

            if (overrides?.corruptPendingSnapshotForKey === leg.ownerKey) {
                // Seed corrupted ledger snapshot directly via store array bypass for test coverage
                store.txs.push({
                    walletId: w.id!,
                    ownerType: leg.ownerType,
                    ownerId: leg.ownerId,
                    ownerRole: leg.ownerRole,
                    ownerKey: leg.ownerKey,
                    type: "BOOKING_EARNING_PENDING",
                    direction: "credit",
                    balanceBucket: "pending",
                    amountPaise: leg.paise,
                    currency: "INR",
                    previousBalancePaise: prev,
                    newBalancePaise: next,
                    status: "posted",
                    referenceType: "payment_allocation",
                    referenceId: alloc.id!,
                    bookingId,
                    paymentId: payment.id!,
                    allocationId: alloc.id!,
                    idempotencyKey: idempKey,
                    description: "Corrupted snapshot test",
                } as unknown as WalletTransaction);
            } else {
                store.txs.push(
                    WalletTransaction.create({
                        id: `wtx_seed_${leg.ownerRole}`,
                        walletId: w.id!,
                        ownerType: leg.ownerType,
                        ownerRole: leg.ownerRole,
                        ownerKey: leg.ownerKey,
                        type: "BOOKING_EARNING_PENDING",
                        direction: "credit",
                        balanceBucket: "pending",
                        amountPaise: leg.paise,
                        currency: "INR",
                        previousBalancePaise: prev,
                        newBalancePaise: next,
                        status: "posted",
                        referenceType: "payment_allocation",
                        referenceId: alloc.id!,
                        bookingId,
                        paymentId: payment.id!,
                        allocationId: alloc.id!,
                        idempotencyKey: idempKey,
                        description: "Seeded Stage 3 pending credit",
                        ...(leg.ownerId !== undefined
                            ? { ownerId: leg.ownerId }
                            : {}),
                    })
                );
            }
        }

        return { booking, payment, alloc };
    };

    return {
        store,
        bookingRepo,
        paymentRepo,
        walletRepo,
        walletTxRepo,
        completeUseCase,
        seedCompletedStage3State,
    };
}

test("Successful ₹800 completion releases 70000/4000/6000 paise, creates 6 paired entries, keeps status: allocated & sets settled", async () => {
    const h = createStage4Harness();
    await h.seedCompletedStage3State({
        initialPendingOverrides: {
            mechanicPending: 70000,
            mechanicAvailable: 50000,
        },
    });

    const result = await h.completeUseCase.execute("mech_1", "bk_1");
    assert.equal(result.bookingId, "bk_1");
    assert.equal(result.status, "completed");
    assert.ok(result.completedAt instanceof Date);

    const alloc = await h.paymentRepo.findAllocationByBookingId("bk_1");
    assert.ok(alloc);
    assert.equal(alloc.status, "allocated");
    assert.equal(alloc.settlementStatus, "settled");
    assert.ok(alloc.settledAt instanceof Date);

    const mechWallet = await h.walletRepo.findByOwner("mechanic", "USER:mech_1");
    const adminPool = await h.walletRepo.findByOwner(
        "admin",
        SYSTEM_ADMIN_POOL_OWNER_KEY
    );
    const platformWallet = await h.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );

    // Mechanic had 70000 pre-existing pending + 70000 from this booking, and 50000 available
    assert.equal(mechWallet?.pendingBalancePaise, 70000);
    assert.equal(mechWallet?.availableBalancePaise, 120000);
    assert.equal(adminPool?.pendingBalancePaise, 0);
    assert.equal(adminPool?.availableBalancePaise, 4000);
    assert.equal(platformWallet?.pendingBalancePaise, 0);
    assert.equal(platformWallet?.availableBalancePaise, 6000);
    assert.equal(platformWallet?.isWithdrawable, false);

    // Verify exact post-update ledger snapshots on Mechanic paired entries
    const mechPendingDebit = await h.walletTxRepo.findByIdempotencyKey(
        "booking_release:alloc_1:USER:mech_1:pending"
    );
    const mechAvailCredit = await h.walletTxRepo.findByIdempotencyKey(
        "booking_release:alloc_1:USER:mech_1:available"
    );
    assert.equal(mechPendingDebit?.previousBalancePaise, 140000);
    assert.equal(mechPendingDebit?.newBalancePaise, 70000);
    assert.equal(mechPendingDebit?.direction, "debit");
    assert.equal(mechPendingDebit?.type, "BOOKING_EARNING_RELEASED");

    assert.equal(mechAvailCredit?.previousBalancePaise, 50000);
    assert.equal(mechAvailCredit?.newBalancePaise, 120000);
    assert.equal(mechAvailCredit?.direction, "credit");
    assert.equal(mechAvailCredit?.type, "BOOKING_EARNING_RELEASED");

    const platAvailCredit = await h.walletTxRepo.findByIdempotencyKey(
        `booking_release:alloc_1:${SYSTEM_PLATFORM_REVENUE_OWNER_KEY}:available`
    );
    assert.equal(platAvailCredit?.type, "PLATFORM_REVENUE_CREDITED");
    assert.equal(platAvailCredit?.amountPaise, 6000);

    // Total ledger count: 3 seeded pending + 6 Stage 4 release entries
    assert.equal(h.store.txs.length, 9);
});

test("Custom allocation split & zero-value share are derived dynamically without hardcoded amounts", async () => {
    const h = createStage4Harness();
    await h.seedCompletedStage3State({
        allocationShares: {
            total: 800,
            mechanic: 740,
            admin: 0,
            platform: 60,
        },
    });

    await h.completeUseCase.execute("mech_1", "bk_1");

    const mechWallet = await h.walletRepo.findByOwner("mechanic", "USER:mech_1");
    const platformWallet = await h.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    const adminPool = await h.walletRepo.findByOwner(
        "admin",
        SYSTEM_ADMIN_POOL_OWNER_KEY
    );

    assert.equal(mechWallet?.availableBalancePaise, 74000);
    assert.equal(platformWallet?.availableBalancePaise, 6000);
    assert.equal(adminPool, null);
    // 2 seeded pending + 4 Stage 4 release entries (none created for 0-value Admin share)
    assert.equal(h.store.txs.length, 6);
});

test("Rejects non-INR payment, non-INR allocation, and currency mismatches cleanly", async () => {
    const h1 = createStage4Harness();
    await h1.seedCompletedStage3State({ paymentCurrency: "USD" });
    await assert.rejects(
        () => h1.completeUseCase.execute("mech_1", "bk_1"),
        /INR currency only/i
    );

    const h2 = createStage4Harness();
    await h2.seedCompletedStage3State({ allocationCurrency: "USD" });
    await assert.rejects(
        () => h2.completeUseCase.execute("mech_1", "bk_1"),
        /INR currency only/i
    );
});

test("Rejects missing/unpaid payment, mismatched allocation links, and invalid settlementStatus", async () => {
    const hUnpaid = createStage4Harness();
    await hUnpaid.seedCompletedStage3State({ paymentStatus: "created" });
    await assert.rejects(
        () => hUnpaid.completeUseCase.execute("mech_1", "bk_1"),
        /payment status/i
    );

    const hWrongPay = createStage4Harness();
    await hWrongPay.seedCompletedStage3State({ allocationPaymentId: "pay_other" });
    await assert.rejects(
        () => hWrongPay.completeUseCase.execute("mech_1", "bk_1"),
        /does not match booking payment/i
    );

    const hPendingStatus = createStage4Harness();
    await hPendingStatus.seedCompletedStage3State({
        allocationSettlementStatus: "pending",
    });
    await assert.rejects(
        () => hPendingStatus.completeUseCase.execute("mech_1", "bk_1"),
        /pending wallet credits must exist/i
    );

    const hAlreadySettled = createStage4Harness();
    await hAlreadySettled.seedCompletedStage3State({
        allocationSettlementStatus: "settled",
    });
    await assert.rejects(
        () => hAlreadySettled.completeUseCase.execute("mech_1", "bk_1"),
        /already processed or settled/i
    );

    const hMismatchAmount = createStage4Harness();
    await hMismatchAmount.seedCompletedStage3State({
        paymentAmountPaise: 90000,
    });
    await assert.rejects(
        () => hMismatchAmount.completeUseCase.execute("mech_1", "bk_1"),
        /does not match payment amount/i
    );
});

test("Rejects missing Stage 3 ledger entry, corrupted snapshot, wrong wallet owner/withdrawability, and insufficient pending balance", async () => {
    const hMissingLedger = createStage4Harness();
    await hMissingLedger.seedCompletedStage3State({
        skipPendingLedgerForKey: "USER:mech_1",
    });
    await assert.rejects(
        () => hMissingLedger.completeUseCase.execute("mech_1", "bk_1"),
        /Missing Stage 3 pending ledger entry/i
    );

    const hCorruptSnap = createStage4Harness();
    await hCorruptSnap.seedCompletedStage3State({
        corruptPendingSnapshotForKey: "USER:mech_1",
    });
    await assert.rejects(
        () => hCorruptSnap.completeUseCase.execute("mech_1", "bk_1"),
        /is inconsistent/i
    );

    const hPlatWithdraw = createStage4Harness();
    await hPlatWithdraw.seedCompletedStage3State({
        platformIsWithdrawable: true,
    });
    await assert.rejects(
        () => hPlatWithdraw.completeUseCase.execute("mech_1", "bk_1"),
        /withdrawability configuration is invalid/i
    );

    const hMissingWallet = createStage4Harness();
    await hMissingWallet.seedCompletedStage3State({
        omitWalletKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
    });
    await assert.rejects(
        () => hMissingWallet.completeUseCase.execute("mech_1", "bk_1"),
        /was not found/i
    );

    const hLowPending = createStage4Harness();
    await hLowPending.seedCompletedStage3State();
    const w = hLowPending.store.wallets.get("wal_mechanic")!;
    hLowPending.store.wallets.set(
        w.id!,
        Wallet.create({ ...w.toObject(), pendingBalancePaise: 1000 })
    );
    await assert.rejects(
        () => hLowPending.completeUseCase.execute("mech_1", "bk_1"),
        /Insufficient pending balance/i
    );
});

test("Duplicate and concurrent completion attempts release earnings only once", async () => {
    const h = createStage4Harness();
    await h.seedCompletedStage3State();

    const [r1, r2] = await Promise.allSettled([
        h.completeUseCase.execute("mech_1", "bk_1"),
        h.completeUseCase.execute("mech_1", "bk_1"),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);

    await assert.rejects(
        () => h.completeUseCase.execute("mech_1", "bk_1"),
        /already been completed/i
    );

    const mechWallet = await h.walletRepo.findByOwner("mechanic", "USER:mech_1");
    assert.equal(mechWallet?.pendingBalancePaise, 0);
    assert.equal(mechWallet?.availableBalancePaise, 70000);
    assert.equal(h.store.txs.length, 9);
});

test("Rollback after wallet failure or ledger failure restores Booking, Allocation, Wallets, and Ledger completely", async () => {
    const hWalletFail = createStage4Harness({ failOnReleaseCall: 2 });
    await hWalletFail.seedCompletedStage3State();
    await assert.rejects(
        () => hWalletFail.completeUseCase.execute("mech_1", "bk_1"),
        /Simulated wallet release failure/
    );
    assert.equal((await hWalletFail.bookingRepo.findById("bk_1"))?.status, "in_progress");
    assert.equal(
        (await hWalletFail.paymentRepo.findAllocationByBookingId("bk_1"))
            ?.settlementStatus,
        "pending_wallet_credited"
    );
    assert.equal(
        (await hWalletFail.walletRepo.findByOwner("mechanic", "USER:mech_1"))
            ?.pendingBalancePaise,
        70000
    );
    assert.equal(hWalletFail.store.txs.length, 3);

    const hLedgerFail = createStage4Harness({ failOnLedgerInsertCall: 4 });
    await hLedgerFail.seedCompletedStage3State();
    await assert.rejects(
        () => hLedgerFail.completeUseCase.execute("mech_1", "bk_1"),
        /Simulated ledger insert failure/
    );
    assert.equal((await hLedgerFail.bookingRepo.findById("bk_1"))?.status, "in_progress");
    assert.equal(
        (await hLedgerFail.paymentRepo.findAllocationByBookingId("bk_1"))
            ?.settlementStatus,
        "pending_wallet_credited"
    );
    assert.equal(
        (await hLedgerFail.walletRepo.findByOwner("mechanic", "USER:mech_1"))
            ?.pendingBalancePaise,
        70000
    );
    assert.equal(
        (await hLedgerFail.walletRepo.findByOwner("mechanic", "USER:mech_1"))
            ?.availableBalancePaise,
        0
    );
    assert.equal(hLedgerFail.store.txs.length, 3);
});
