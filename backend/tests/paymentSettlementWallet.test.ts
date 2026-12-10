import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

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
import type { IPaymentGateway } from "../src/application/contracts/IPaymentGateway.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../src/application/constants/walletConfig.js";
import { PaymentSettlementHelper } from "../src/application/useCase/booking/PaymentSettlementHelper.js";
import { VerifyPaymentUseCase } from "../src/application/useCase/booking/VerifyPaymentUseCase.js";
import { HandlePaymentWebhookUseCase } from "../src/application/useCase/booking/HandlePaymentWebhookUseCase.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";

class InMemoryStage3Store {
    bookings = new Map<string, Booking>();
    payments = new Map<string, Payment>();
    allocations = new Map<string, PaymentAllocation>();
    wallets = new Map<string, Wallet>();
    txs: WalletTransaction[] = [];
    seq = 1;

    clone(): InMemoryStage3Store {
        const copy = new InMemoryStage3Store();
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
        copy.txs = this.txs.map((t) => WalletTransaction.create(t.toObject()));
        return copy;
    }

    restore(snapshot: InMemoryStage3Store) {
        this.bookings = snapshot.bookings;
        this.payments = snapshot.payments;
        this.allocations = snapshot.allocations;
        this.wallets = snapshot.wallets;
        this.txs = snapshot.txs;
        this.seq = snapshot.seq;
    }
}

class SerializedInMemoryTransactionManager implements ITransactionManager {
    private queue: Promise<void> = Promise.resolve();

    constructor(private readonly store: InMemoryStage3Store) {}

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

function createHarness(options?: { failOnLedgerInsertAttempt?: number }) {
    const store = new InMemoryStage3Store();
    const txManager = new SerializedInMemoryTransactionManager(store);
    const keySecret = "rzp_test_secret_123456";
    const webhookSecret = "whsec_test_123456";
    let ledgerAttempt = 0;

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
            expectedCurrentStatuses?: BookingStatus[]
        ) {
            const current = store.bookings.get(bookingId);
            if (!current) return null;
            if (
                expectedCurrentStatuses &&
                !expectedCurrentStatuses.includes(current.status)
            ) {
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
            for (const p of store.payments.values()) {
                if (p.bookingId === bookingId) return p;
            }
            return null;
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
            expectedCurrentStatuses?: PaymentStatus[]
        ) {
            const current = store.payments.get(paymentId);
            if (!current) return null;
            if (
                expectedCurrentStatuses &&
                !expectedCurrentStatuses.includes(current.status)
            ) {
                return null;
            }
            const updated = Payment.create({
                ...current.toObject(),
                ...fields,
                status,
            });
            store.payments.set(paymentId, updated);
            return updated;
        },
        async createAllocation(alloc) {
            for (const existing of store.allocations.values()) {
                if (existing.bookingId === alloc.bookingId) {
                    throw new ConflictError(
                        "Duplicate allocation",
                        "DUPLICATE_ALLOCATION"
                    );
                }
            }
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
            expectedCurrentSettlementStatuses?: AllocationSettlementStatus[]
        ) {
            const current = store.allocations.get(allocationId);
            if (!current) return null;
            if (
                expectedCurrentSettlementStatuses &&
                current.settlementStatus !== undefined &&
                !expectedCurrentSettlementStatuses.includes(
                    current.settlementStatus
                )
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
        async releasePendingToAvailable() {
            return null;
        },
        async creditAvailableBalance() {
            throw new Error("Unused in stage 3");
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

    const walletTxRepo: IWalletTransactionRepository = {
        async createEntry(entry) {
            ledgerAttempt++;
            if (
                options?.failOnLedgerInsertAttempt !== undefined &&
                ledgerAttempt === options.failOnLedgerInsertAttempt
            ) {
                throw new Error("Simulated database failure on ledger write");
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
            const filtered = store.txs.filter(
                (t) => t.walletId === criteria.walletId
            );
            return { items: filtered, total: filtered.length };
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
            for (const t of store.txs) {
                if (t.walletId === walletId && t.balanceBucket === "pending") {
                    pendingNetPaise +=
                        t.direction === "credit"
                            ? t.amountPaise
                            : -t.amountPaise;
                }
            }
            return {
                pendingNetPaise,
                availableNetPaise: 0,
                reservedNetPaise: 0,
            };
        },
    };

    let refundCalls = 0;
    const paymentGateway: IPaymentGateway = {
        getKeyId: () => "rzp_test_key",
        async createOrder(input) {
            return {
                orderId: "order_1",
                amount: input.amountPaise,
                currency: input.currency,
                receipt: input.receipt,
                status: "created",
            };
        },
        verifyPaymentSignature(input) {
            const expected = crypto
                .createHmac("sha256", keySecret)
                .update(`${input.orderId}|${input.paymentId}`)
                .digest("hex");
            return expected === input.signature;
        },
        verifyWebhookSignature(rawBody, signature) {
            const expected = crypto
                .createHmac("sha256", webhookSecret)
                .update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody))
                .digest("hex");
            return expected === signature;
        },
        async fetchPayment(paymentId) {
            return {
                paymentId,
                orderId: "order_test_1",
                status: "captured",
                amount: 80000,
                currency: "INR",
                captured: true,
            };
        },
        async refundPayment(input) {
            refundCalls++;
            return {
                refundId: "rfnd_1",
                paymentId: input.paymentId,
                amount: input.amountPaise ?? 80000,
                status: "processed",
            };
        },
    };

    const settlementHelper = new PaymentSettlementHelper(
        bookingRepo,
        paymentRepo,
        paymentGateway,
        txManager,
        walletRepo,
        walletTxRepo,
        paymentRepo
    );

    const verifyUseCase = new VerifyPaymentUseCase(
        bookingRepo,
        paymentRepo,
        paymentGateway,
        settlementHelper
    );
    const webhookUseCase = new HandlePaymentWebhookUseCase(
        bookingRepo,
        paymentRepo,
        paymentGateway,
        settlementHelper
    );

    const signCheckout = (orderId: string, paymentId: string) =>
        crypto
            .createHmac("sha256", keySecret)
            .update(`${orderId}|${paymentId}`)
            .digest("hex");

    const signWebhook = (rawBody: string) =>
        crypto
            .createHmac("sha256", webhookSecret)
            .update(rawBody)
            .digest("hex");

    const seedPendingBookingAndPayment = async (opts?: {
        expired?: boolean;
        mechanicId?: string;
    }) => {
        const booking = await bookingRepo.create(
            Booking.create({
                id: "bk_seed_1",
                userId: "cust_1",
                vehicleId: "veh_1",
                mechanicId: opts?.mechanicId ?? "mech_1",
                bookingType: "scheduled",
                serviceType: "General Service",
                serviceAddress: "MG Road",
                scheduledDate: new Date(Date.now() + 86400000),
                slot: "morning",
                bookingAmount: 800,
                status: opts?.expired ? "expired" : "pending_payment",
                reservationExpiresAt: new Date(
                    Date.now() + (opts?.expired ? -60000 : 600000)
                ),
            })
        );
        const payment = await paymentRepo.create(
            Payment.create({
                id: "pay_seed_1",
                bookingId: booking.id!,
                userId: "cust_1",
                mechanicId: opts?.mechanicId ?? "mech_1",
                amount: 800,
                amountPaise: 80000,
                currency: "INR",
                razorpayOrderId: "order_test_1",
                status: "created",
                idempotencyKey: `${booking.id!}:order_test_1`,
            })
        );
        return { booking, payment };
    };

    return {
        store,
        bookingRepo,
        paymentRepo,
        walletRepo,
        walletTxRepo,
        verifyUseCase,
        webhookUseCase,
        signCheckout,
        signWebhook,
        seedPendingBookingAndPayment,
        getRefundCalls: () => refundCalls,
    };
}

test("Scheduled booking verification credits 70000/4000/6000 pending paise, 3 ledger entries, and preserves status: allocated", async () => {
    const h = createHarness();
    await h.seedPendingBookingAndPayment();

    const sig = h.signCheckout("order_test_1", "pay_rzp_1");
    const res = await h.verifyUseCase.execute("cust_1", {
        bookingId: "bk_seed_1",
        razorpayOrderId: "order_test_1",
        razorpayPaymentId: "pay_rzp_1",
        razorpaySignature: sig,
    });

    assert.equal(res.bookingStatus, "confirmed");
    assert.equal(res.paymentStatus, "paid");
    assert.equal(res.allocation.status, "allocated");
    assert.equal(res.allocation.totalAmount, 800);
    assert.equal(res.allocation.mechanicShare, 700);
    assert.equal(res.allocation.adminShare, 40);
    assert.equal(res.allocation.superAdminShare, 60);

    const allocation = await h.paymentRepo.findAllocationByBookingId("bk_seed_1");
    assert.ok(allocation);
    assert.equal(allocation.status, "allocated");
    assert.equal(allocation.settlementStatus, "pending_wallet_credited");

    const mechWallet = await h.walletRepo.findByOwner("mechanic", "USER:mech_1");
    const adminPool = await h.walletRepo.findByOwner(
        "admin",
        SYSTEM_ADMIN_POOL_OWNER_KEY
    );
    const platformRevenue = await h.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );

    assert.ok(mechWallet);
    assert.equal(mechWallet.pendingBalancePaise, 70000);
    assert.equal(mechWallet.availableBalancePaise, 0);
    assert.equal(mechWallet.totalEarningsPaise, 70000);
    assert.equal(mechWallet.isWithdrawable, true);

    assert.ok(adminPool);
    assert.equal(adminPool.pendingBalancePaise, 4000);
    assert.equal(adminPool.availableBalancePaise, 0);
    assert.equal(adminPool.totalEarningsPaise, 4000);

    assert.ok(platformRevenue);
    assert.equal(platformRevenue.pendingBalancePaise, 6000);
    assert.equal(platformRevenue.availableBalancePaise, 0);
    assert.equal(platformRevenue.totalEarningsPaise, 6000);
    assert.equal(platformRevenue.isWithdrawable, false);

    assert.equal(h.store.txs.length, 3);
    for (const entry of h.store.txs) {
        assert.equal(entry.type, "BOOKING_EARNING_PENDING");
        assert.equal(entry.direction, "credit");
        assert.equal(entry.balanceBucket, "pending");
        assert.equal(entry.previousBalancePaise, 0);
        assert.equal(entry.newBalancePaise, entry.amountPaise);
    }
});

test("Repeated verification, repeated webhooks, and concurrent verify+webhook never duplicate pending wallet credits", async () => {
    const h = createHarness();
    await h.seedPendingBookingAndPayment();

    const sig = h.signCheckout("order_test_1", "pay_rzp_1");
    const webhookBody = JSON.stringify({
        event: "payment.captured",
        payload: {
            payment: {
                entity: {
                    id: "pay_rzp_1",
                    order_id: "order_test_1",
                    amount: 80000,
                    currency: "INR",
                    status: "captured",
                },
            },
        },
    });
    const whSig = h.signWebhook(webhookBody);

    // Concurrent verify + webhook + duplicate verify + duplicate webhook
    const results = await Promise.all([
        h.verifyUseCase.execute("cust_1", {
            bookingId: "bk_seed_1",
            razorpayOrderId: "order_test_1",
            razorpayPaymentId: "pay_rzp_1",
            razorpaySignature: sig,
        }),
        h.webhookUseCase.execute(webhookBody, whSig, JSON.parse(webhookBody)),
        h.verifyUseCase.execute("cust_1", {
            bookingId: "bk_seed_1",
            razorpayOrderId: "order_test_1",
            razorpayPaymentId: "pay_rzp_1",
            razorpaySignature: sig,
        }),
        h.webhookUseCase.execute(webhookBody, whSig, JSON.parse(webhookBody)),
    ]);

    assert.equal(results.length, 4);
    assert.equal(h.store.txs.length, 3);

    const mechWallet = await h.walletRepo.findByOwner("mechanic", "USER:mech_1");
    const adminPool = await h.walletRepo.findByOwner(
        "admin",
        SYSTEM_ADMIN_POOL_OWNER_KEY
    );
    const platformRevenue = await h.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    assert.equal(mechWallet?.pendingBalancePaise, 70000);
    assert.equal(adminPool?.pendingBalancePaise, 4000);
    assert.equal(platformRevenue?.pendingBalancePaise, 6000);
});

test("Duplicate idempotency key does not create inconsistent wallet balance or ledger entries", async () => {
    const h = createHarness();
    await h.seedPendingBookingAndPayment();

    // Verify once cleanly -> commits allocation + 3 wallets + 3 ledger entries
    const sig = h.signCheckout("order_test_1", "pay_rzp_1");
    await h.verifyUseCase.execute("cust_1", {
        bookingId: "bk_seed_1",
        razorpayOrderId: "order_test_1",
        razorpayPaymentId: "pay_rzp_1",
        razorpaySignature: sig,
    });

    // Even if allocation were tampered back to "failed" settlementStatus, existing ledger keys prevent re-crediting
    const alloc = await h.paymentRepo.findAllocationByBookingId("bk_seed_1");
    assert.ok(alloc?.id);
    await h.paymentRepo.updateAllocationSettlementStatus(alloc.id, "failed");

    await h.verifyUseCase.execute("cust_1", {
        bookingId: "bk_seed_1",
        razorpayOrderId: "order_test_1",
        razorpayPaymentId: "pay_rzp_1",
        razorpaySignature: sig,
    });

    const mechWallet = await h.walletRepo.findByOwner("mechanic", "USER:mech_1");
    assert.equal(mechWallet?.pendingBalancePaise, 70000);
    assert.equal(h.store.txs.length, 3);
    const syncedAlloc = await h.paymentRepo.findAllocationByBookingId("bk_seed_1");
    assert.equal(syncedAlloc?.settlementStatus, "pending_wallet_credited");
});

test("Failure on ledger write rolls back Payment, Booking, PaymentAllocation, and all Wallets atomically", async () => {
    const h = createHarness({ failOnLedgerInsertAttempt: 2 });
    await h.seedPendingBookingAndPayment();

    const sig = h.signCheckout("order_test_1", "pay_rzp_1");
    await assert.rejects(
        () =>
            h.verifyUseCase.execute("cust_1", {
                bookingId: "bk_seed_1",
                razorpayOrderId: "order_test_1",
                razorpayPaymentId: "pay_rzp_1",
                razorpaySignature: sig,
            }),
        /Simulated database failure/
    );

    const booking = await h.bookingRepo.findById("bk_seed_1");
    const payment = await h.paymentRepo.findById("pay_seed_1");
    const allocation = await h.paymentRepo.findAllocationByBookingId("bk_seed_1");

    assert.equal(booking?.status, "pending_payment");
    assert.equal(payment?.status, "created");
    assert.equal(allocation, null);
    assert.equal(h.store.wallets.size, 0);
    assert.equal(h.store.txs.length, 0);
});

test("Missing mechanic owner rejects cleanly and rolls back payment settlement", async () => {
    const h = createHarness();
    await h.seedPendingBookingAndPayment({ mechanicId: "   " });

    const sig = h.signCheckout("order_test_1", "pay_rzp_1");
    await assert.rejects(
        () =>
            h.verifyUseCase.execute("cust_1", {
                bookingId: "bk_seed_1",
                razorpayOrderId: "order_test_1",
                razorpayPaymentId: "pay_rzp_1",
                razorpaySignature: sig,
            }),
        ConflictError
    );

    assert.equal((await h.bookingRepo.findById("bk_seed_1"))?.status, "pending_payment");
    assert.equal(h.store.wallets.size, 0);
    assert.equal(h.store.txs.length, 0);
});

test("Expired booking refund flow remains unchanged and does not credit any wallet", async () => {
    const h = createHarness();
    await h.seedPendingBookingAndPayment({ expired: true });

    const sig = h.signCheckout("order_test_1", "pay_rzp_1");
    await assert.rejects(
        () =>
            h.verifyUseCase.execute("cust_1", {
                bookingId: "bk_seed_1",
                razorpayOrderId: "order_test_1",
                razorpayPaymentId: "pay_rzp_1",
                razorpaySignature: sig,
            }),
        /Automatic refund has been initiated/
    );

    assert.equal(h.getRefundCalls(), 1);
    assert.equal((await h.paymentRepo.findById("pay_seed_1"))?.status, "refunded");
    assert.equal(h.store.wallets.size, 0);
    assert.equal(h.store.txs.length, 0);
});

