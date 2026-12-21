import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Types } from "mongoose";

import { User } from "../src/domain/User/entities/User.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { MechanicSchedule } from "../src/domain/User/entities/MechanicSchedule.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { Payment } from "../src/domain/User/entities/Payment.js";
import { Wallet } from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import { UserSubscriptionPlan } from "../src/domain/userSubscription/UserSubscriptionPlan.js";
import {
    MS_PER_DAY,
    UserSubscription,
} from "../src/domain/userSubscription/UserSubscription.js";
import { UserSubscriptionPayment } from "../src/domain/userSubscription/UserSubscriptionPayment.js";
import { ScheduledBookingEligibilityPolicy } from "../src/domain/userSubscription/ScheduledBookingEligibilityPolicy.js";
import { DEFAULT_USER_SUBSCRIPTION_PLANS } from "../src/application/constants/userSubscriptionPlans.js";
import { SYSTEM_PLATFORM_REVENUE_OWNER_KEY } from "../src/application/constants/walletConfig.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../src/domain/repositories/IVehicleRepository.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicScheduleRepository } from "../src/domain/repositories/IMechanicScheduleRepository.js";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.js";
import type { IPaymentRepository } from "../src/domain/repositories/IPaymentRepository.js";
import type { IWalletRepository } from "../src/domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../src/domain/repositories/IWalletTransactionRepository.js";
import type { IUserSubscriptionPlanRepository } from "../src/domain/repositories/IUserSubscriptionPlanRepository.js";
import type { IUserSubscriptionRepository } from "../src/domain/repositories/IUserSubscriptionRepository.js";
import type { IUserSubscriptionPaymentRepository } from "../src/domain/repositories/IUserSubscriptionPaymentRepository.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import type { IPaymentGateway } from "../src/application/contracts/IPaymentGateway.js";
import { UserSubscriptionSettlementHelper } from "../src/application/services/UserSubscriptionSettlementHelper.js";
import { ScheduledBookingEligibilityService } from "../src/application/services/ScheduledBookingEligibilityService.js";
import {
    CreateUserSubscriptionPlanUseCase,
    UpdateUserSubscriptionPlanStatusUseCase,
} from "../src/application/useCase/userSubscription/UserSubscriptionPlanUseCases.js";
import {
    CreateUserSubscriptionOrderUseCase,
    GetMyUserSubscriptionUseCase,
    RecoverUserSubscriptionPaymentUseCase,
    VerifyUserSubscriptionPaymentUseCase,
} from "../src/application/useCase/userSubscription/UserSubscriptionPaymentUseCases.js";
import { CreateBookingReservationUseCase } from "../src/application/useCase/booking/CreateBookingReservationUseCase.js";
import { CreatePaymentOrderUseCase } from "../src/application/useCase/booking/CreatePaymentOrderUseCase.js";
import { CreateSlotBookingUseCase } from "../src/application/useCase/user/CreateSlotBookingUseCase.js";
import { HandlePaymentWebhookUseCase } from "../src/application/useCase/booking/HandlePaymentWebhookUseCase.js";
import { PaymentSettlementHelper } from "../src/application/useCase/booking/PaymentSettlementHelper.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

function oid(): string {
    return new Types.ObjectId().toString();
}

class InMemoryTxManager implements ITransactionManager {
    async execute<T>(fn: (ctx: ITransactionContext) => Promise<T>): Promise<T> {
        return await fn({} as ITransactionContext);
    }
}

class InMemoryUserRepo implements IUserRepository {
    public users = new Map<string, User>();
    async save(u: User) { this.users.set(u.userId!, u); return u; }
    async findbyemail(email: string) { return [...this.users.values()].find((u) => u.email === email) ?? null; }
    async findAll() { return [...this.users.values()]; }
    async createGoogleUser(data: { fullName: string; email: string; googleId: string }): Promise<User> {
        const u = new User(data.fullName, data.email, "", undefined, ["user"], oid(), data.googleId, "GOOGLE");
        this.users.set(u.userId!, u);
        return u;
    }
    async findById(id: string) { return this.users.get(id) ?? null; }
    async updateStatus() { return null; }
    async updatePassword() { return null; }
    async addRole() { return null; }
    async updateActiveRole() { return null; }
    async findByIds(ids: string[]) { return ids.map((id) => this.users.get(id)).filter((u): u is User => Boolean(u)); }
    async findIdsByNameSearch() { return []; }
}

class InMemoryPlanRepo implements IUserSubscriptionPlanRepository {
    public plans = new Map<string, UserSubscriptionPlan>();
    async create(plan: UserSubscriptionPlan) {
        const id = oid();
        const saved = new UserSubscriptionPlan({
            id,
            code: plan.code,
            name: plan.name,
            description: plan.description,
            pricePaise: plan.pricePaise,
            currency: plan.currency,
            durationDays: plan.durationDays,
            isActive: plan.isActive,
            createdBy: plan.createdBy,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        this.plans.set(id, saved);
        return saved;
    }
    async findById(id: string) { return this.plans.get(id) ?? null; }
    async findByCode(code: string) { return [...this.plans.values()].find((p) => p.code === code) ?? null; }
    async findAll() { return [...this.plans.values()]; }
    async findActive() { return [...this.plans.values()].filter((p) => p.isActive); }
    async updateDetails(id: string, details: Parameters<IUserSubscriptionPlanRepository["updateDetails"]>[1]) {
        const existing = this.plans.get(id);
        if (!existing) return null;
        existing.updateDetails(details);
        return existing;
    }
    async updateStatus(id: string, isActive: boolean) {
        const existing = this.plans.get(id);
        if (!existing) return null;
        existing.setActiveStatus(isActive);
        return existing;
    }
    async upsertDefaultPlanIfAbsent(plan: UserSubscriptionPlan) {
        if (await this.findByCode(plan.code)) return false;
        await this.create(plan);
        return true;
    }
}

class InMemoryUserSubRepo implements IUserSubscriptionRepository {
    public subs = new Map<string, UserSubscription>();
    async findByUserId(userId: string) {
        return [...this.subs.values()].find((s) => s.userId === userId) ?? null;
    }
    async findById(id: string) { return this.subs.get(id) ?? null; }
    async createInitial(sub: UserSubscription) {
        if (await this.findByUserId(sub.userId)) {
            throw new ConflictError("Duplicate user subscription", "USER_SUBSCRIPTION_ALREADY_EXISTS");
        }
        const id = oid();
        const saved = new UserSubscription({
            id,
            userId: sub.userId,
            planId: sub.planId,
            planSnapshot: sub.planSnapshot,
            latestPaymentId: sub.latestPaymentId,
            startsAt: sub.startsAt,
            expiresAt: sub.expiresAt,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        this.subs.set(id, saved);
        return saved;
    }
    async extendValidity(params: Parameters<IUserSubscriptionRepository["extendValidity"]>[0]) {
        const existing = this.subs.get(params.subscriptionId);
        if (!existing || existing.expiresAt.getTime() !== params.expectedExpiresAt.getTime()) {
            return null;
        }
        const updated = new UserSubscription({
            id: existing.id,
            userId: existing.userId,
            planId: params.planId,
            planSnapshot: params.planSnapshot,
            latestPaymentId: params.latestPaymentId,
            startsAt: existing.startsAt,
            expiresAt: params.newExpiresAt,
            createdAt: existing.createdAt,
            updatedAt: new Date(),
        });
        this.subs.set(existing.id!, updated);
        return updated;
    }
}

class InMemoryUserSubPaymentRepo implements IUserSubscriptionPaymentRepository {
    public payments = new Map<string, UserSubscriptionPayment>();
    async create(p: UserSubscriptionPayment) {
        const id = oid();
        const saved = new UserSubscriptionPayment({
            id,
            userId: p.userId,
            subscriptionId: p.subscriptionId,
            planId: p.planId,
            planSnapshot: p.planSnapshot,
            purchaseType: p.purchaseType,
            amountInPaise: p.amountInPaise,
            currency: p.currency,
            razorpayOrderId: p.razorpayOrderId,
            razorpayPaymentId: p.razorpayPaymentId,
            razorpaySignature: p.razorpaySignature,
            idempotencyKey: p.idempotencyKey,
            status: p.status,
            checkoutExpiresAt: p.checkoutExpiresAt,
            failureReason: p.failureReason,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        this.payments.set(id, saved);
        return saved;
    }
    async findById(id: string) { return this.payments.get(id) ?? null; }
    async findByRazorpayOrderId(orderId: string) {
        return [...this.payments.values()].find((p) => p.razorpayOrderId === orderId) ?? null;
    }
    async findByRazorpayPaymentId(paymentId: string) {
        return [...this.payments.values()].find((p) => p.razorpayPaymentId === paymentId) ?? null;
    }
    async findActiveCheckoutByUserAndPlan(userId: string, planId: string, purchaseType: string, now: Date) {
        return [...this.payments.values()].find(
            (p) => p.userId === userId && p.planId === planId && p.purchaseType === purchaseType && p.status === "created" && p.checkoutExpiresAt > now
        ) ?? null;
    }
    async findActiveCheckoutByUser(userId: string, now: Date) {
        return [...this.payments.values()].find(
            (p) => p.userId === userId && p.status === "created" && p.checkoutExpiresAt > now
        ) ?? null;
    }
    async findLatestByUserId(userId: string) {
        const list = [...this.payments.values()].filter((p) => p.userId === userId);
        return list.at(-1) ?? null;
    }
    async findHistoryByUserId(userId: string, page: number, limit: number) {
        const list = [...this.payments.values()].filter((p) => p.userId === userId);
        return { items: list.slice((page - 1) * limit, page * limit), total: list.length };
    }
    async markProcessedCaptured(params: Parameters<IUserSubscriptionPaymentRepository["markProcessedCaptured"]>[0]) {
        const existing = this.payments.get(params.paymentId);
        if (!existing) return null;
        const updated = new UserSubscriptionPayment({
            id: existing.id,
            userId: existing.userId,
            subscriptionId: params.subscriptionId,
            planId: existing.planId,
            planSnapshot: existing.planSnapshot,
            purchaseType: existing.purchaseType,
            amountInPaise: existing.amountInPaise,
            currency: existing.currency,
            razorpayOrderId: existing.razorpayOrderId,
            razorpayPaymentId: params.razorpayPaymentId,
            razorpaySignature: params.razorpaySignature,
            idempotencyKey: existing.idempotencyKey,
            status: "captured",
            checkoutExpiresAt: existing.checkoutExpiresAt,
            paidAt: params.paidAt,
            processedAt: params.processedAt,
            createdAt: existing.createdAt,
            updatedAt: new Date(),
        });
        this.payments.set(existing.id!, updated);
        return updated;
    }
    async markNonActivatedState(params: Parameters<IUserSubscriptionPaymentRepository["markNonActivatedState"]>[0]) {
        const existing = this.payments.get(params.paymentId);
        if (!existing) return null;
        const updated = new UserSubscriptionPayment({
            id: existing.id,
            userId: existing.userId,
            subscriptionId: existing.subscriptionId,
            planId: existing.planId,
            planSnapshot: existing.planSnapshot,
            purchaseType: existing.purchaseType,
            amountInPaise: existing.amountInPaise,
            currency: existing.currency,
            razorpayOrderId: existing.razorpayOrderId,
            razorpayPaymentId: params.razorpayPaymentId ?? existing.razorpayPaymentId,
            razorpaySignature: params.razorpaySignature ?? existing.razorpaySignature,
            idempotencyKey: existing.idempotencyKey,
            status: params.targetStatus,
            checkoutExpiresAt: existing.checkoutExpiresAt,
            failureReason: params.failureReason ?? existing.failureReason,
            paidAt: params.paidAt ?? existing.paidAt,
            createdAt: existing.createdAt,
            updatedAt: new Date(),
        });
        this.payments.set(existing.id!, updated);
        return updated;
    }
}

class InMemoryWalletRepo implements IWalletRepository {
    public wallets = new Map<string, Wallet>();
    async findOrCreateWallet(params: Parameters<IWalletRepository["findOrCreateWallet"]>[0]) {
        const existing = [...this.wallets.values()].find(
            (w) => w.ownerRole === params.ownerRole && w.ownerKey === params.ownerKey
        );
        if (existing) return existing;
        const saved = Wallet.create({
            id: oid(),
            ownerType: params.ownerType,
            ownerRole: params.ownerRole,
            ownerKey: params.ownerKey,
            currency: "INR",
            availableBalancePaise: 0,
            pendingBalancePaise: 0,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 0,
            isWithdrawable: params.isWithdrawable,
        });
        this.wallets.set(saved.id!, saved);
        return saved;
    }
    async findByOwnerKey(ownerKey: string) {
        return [...this.wallets.values()].find((w) => w.ownerKey === ownerKey) ?? null;
    }
    async findByOwner(ownerRole: string, ownerKey: string) {
        return [...this.wallets.values()].find((w) => w.ownerRole === ownerRole && w.ownerKey === ownerKey) ?? null;
    }
    async findById(id: string) { return this.wallets.get(id) ?? null; }
    async creditPendingBalance(): ReturnType<IWalletRepository["creditPendingBalance"]> { throw new Error("unused"); }
    async releasePendingToAvailable(): ReturnType<IWalletRepository["releasePendingToAvailable"]> { return null; }
    async reserveAvailableBalance(): ReturnType<IWalletRepository["reserveAvailableBalance"]> { return null; }
    async releaseReservedToAvailable(): ReturnType<IWalletRepository["releaseReservedToAvailable"]> { return null; }
    async markReservedAsWithdrawn(): ReturnType<IWalletRepository["markReservedAsWithdrawn"]> { return null; }
    async creditAvailableBalance(walletId: string, amountPaise: number) {
        const w = this.wallets.get(walletId)!;
        const prev = w.availableBalancePaise;
        const next = prev + amountPaise;
        const updated = Wallet.create({
            ...(w.id !== undefined ? { id: w.id } : {}),
            ownerType: w.ownerType,
            ownerRole: w.ownerRole,
            ownerKey: w.ownerKey,
            currency: w.currency,
            availableBalancePaise: next,
            pendingBalancePaise: w.pendingBalancePaise,
            reservedBalancePaise: w.reservedBalancePaise,
            totalWithdrawnPaise: w.totalWithdrawnPaise,
            totalEarningsPaise: w.totalEarningsPaise + amountPaise,
            isWithdrawable: w.isWithdrawable,
        });
        this.wallets.set(walletId, updated);
        return { wallet: updated, previousBalancePaise: prev, newBalancePaise: next };
    }
}

class InMemoryWalletTxRepo implements IWalletTransactionRepository {
    public entries: WalletTransaction[] = [];
    async findByIdempotencyKey(key: string) {
        return this.entries.find((e) => e.idempotencyKey === key) ?? null;
    }
    async createEntry(entry: WalletTransaction) {
        this.entries.push(entry);
        return entry;
    }
    async findByWalletId() { return { items: [...this.entries], total: this.entries.length }; }
    async findByReference(referenceType: string, referenceId: string) {
        return this.entries.filter((e) => e.referenceType === referenceType && e.referenceId === referenceId);
    }
    async summarizeByWalletId() {
        return { pendingNetPaise: 0, availableNetPaise: 0, reservedNetPaise: 0 };
    }
}

class MockGateway implements IPaymentGateway {
    public secret = "test_rzp_secret";
    public webhookSecret = "test_webhook_secret";
    public nextOrderSeq = 1;
    public fetchedStatus = "captured";
    public fetchedCaptured = true;
    public fetchedAmountOverride?: number;
    getKeyId() { return "rzp_test_key"; }
    async createOrder(input: Parameters<IPaymentGateway["createOrder"]>[0]) {
        return {
            orderId: `order_${this.nextOrderSeq++}`,
            amount: input.amountPaise,
            currency: input.currency,
            receipt: input.receipt,
            status: "created",
        };
    }
    sign(orderId: string, paymentId: string): string {
        return crypto.createHmac("sha256", this.secret).update(`${orderId}|${paymentId}`).digest("hex");
    }
    verifyPaymentSignature(input: Parameters<IPaymentGateway["verifyPaymentSignature"]>[0]) {
        return input.signature === this.sign(input.orderId, input.paymentId);
    }
    verifyWebhookSignature(rawBody: Buffer | string, sig: string) {
        const expected = crypto.createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex");
        return sig === expected;
    }
    async fetchPayment(paymentId: string) {
        return {
            paymentId,
            orderId: "order_1",
            status: this.fetchedStatus,
            amount: this.fetchedAmountOverride ?? 29900,
            currency: "INR",
            captured: this.fetchedCaptured,
        };
    }
    async fetchOrderPayments() { return []; }
    async refundPayment(): ReturnType<IPaymentGateway["refundPayment"]> {
        return { refundId: "rfnd_1", paymentId: "pay_1", amount: 0, status: "processed" };
    }
}

test("UserSubscriptionPlan & UserSubscription domain validation, exact expiry boundary, and early/expired renewal", () => {
    const seed = DEFAULT_USER_SUBSCRIPTION_PLANS[0]!;
    assert.equal(seed.code, "premium-90-days");
    assert.equal(seed.pricePaise, 29900);
    assert.equal(seed.durationDays, 90);

    assert.throws(() => new UserSubscriptionPlan({
        code: "bad",
        name: "Invalid",
        pricePaise: 0,
        currency: "INR",
        durationDays: 90,
        isActive: true,
        createdBy: null,
    }));

    const startsAt = new Date("2026-01-01T00:00:00.000Z");
    const sub = UserSubscription.createInitial({
        userId: oid(),
        planSnapshot: {
            planId: oid(),
            code: "premium-90-days",
            name: "RoadAssist Premium",
            pricePaise: 29900,
            durationDays: 90,
            currency: "INR",
        },
        startsAt,
        latestPaymentId: oid(),
    });

    const exactExpiry = new Date(startsAt.getTime() + 90 * MS_PER_DAY);
    assert.equal(sub.isActive(new Date(exactExpiry.getTime() - 1)), true);
    assert.equal(sub.isActive(exactExpiry), false);
    assert.equal(sub.getEffectiveStatus(exactExpiry), "expired");

    // Early renewal extends from current expiresAt
    const earlyNow = new Date(startsAt.getTime() + 30 * MS_PER_DAY);
    const earlyRenewal = sub.calculateRenewalWindow(earlyNow, 90);
    assert.equal(earlyRenewal.newExpiresAt.getTime(), exactExpiry.getTime() + 90 * MS_PER_DAY);

    // Expired renewal starts from activation time
    const expiredNow = new Date(exactExpiry.getTime() + 10 * MS_PER_DAY);
    const expiredRenewal = sub.calculateRenewalWindow(expiredNow, 90);
    assert.equal(expiredRenewal.newExpiresAt.getTime(), expiredNow.getTime() + 90 * MS_PER_DAY);
});

test("ScheduledBookingEligibilityPolicy covers all normal, cooldown, active-booking, Premium, and post-expiry rules", () => {
    const now = new Date("2026-06-01T10:00:00.000Z");
    const userId = oid();

    // 1. No completed booking & no active booking -> ELIGIBLE
    const clean = ScheduledBookingEligibilityPolicy.evaluate({
        subscription: null,
        latestCompletedBookingAt: null,
        activeScheduledBooking: null,
        now,
    });
    assert.equal(clean.eligible, true);
    assert.equal(clean.reason, "ELIGIBLE");

    // 2. Active scheduled booking blocks normal user
    const activeBlocked = ScheduledBookingEligibilityPolicy.evaluate({
        subscription: null,
        latestCompletedBookingAt: null,
        activeScheduledBooking: { id: "bk_1", status: "pending_payment" },
        now,
    });
    assert.equal(activeBlocked.eligible, false);
    assert.equal(activeBlocked.reason, "ACTIVE_SCHEDULED_BOOKING_EXISTS");

    // 3. Completed scheduled booking 10 days ago blocks normal user
    const completed10dAgo = new Date(now.getTime() - 10 * MS_PER_DAY);
    const cooldown = ScheduledBookingEligibilityPolicy.evaluate({
        subscription: null,
        latestCompletedBookingAt: completed10dAgo,
        activeScheduledBooking: null,
        now,
    });
    assert.equal(cooldown.eligible, false);
    assert.equal(cooldown.reason, "BOOKING_COOLDOWN_ACTIVE");
    assert.equal(cooldown.nextEligibleBookingAt?.getTime(), completed10dAgo.getTime() + 90 * MS_PER_DAY);

    // 4. Exact 90-day boundary -> ELIGIBLE
    const completed90dAgo = new Date(now.getTime() - 90 * MS_PER_DAY);
    const boundary = ScheduledBookingEligibilityPolicy.evaluate({
        subscription: null,
        latestCompletedBookingAt: completed90dAgo,
        activeScheduledBooking: null,
        now,
    });
    assert.equal(boundary.eligible, true);
    assert.equal(boundary.reason, "ELIGIBLE");

    // 5. Active Premium bypasses cooldown and active-booking stacking limit
    const activeSub = UserSubscription.createInitial({
        userId,
        planSnapshot: {
            planId: oid(),
            code: "premium-90-days",
            name: "RoadAssist Premium",
            pricePaise: 29900,
            durationDays: 90,
            currency: "INR",
        },
        startsAt: new Date(now.getTime() - 5 * MS_PER_DAY),
        latestPaymentId: oid(),
    });
    const premiumRes = ScheduledBookingEligibilityPolicy.evaluate({
        subscription: activeSub,
        latestCompletedBookingAt: completed10dAgo,
        activeScheduledBooking: { id: "bk_1", status: "confirmed" },
        now,
    });
    assert.equal(premiumRes.eligible, true);
    assert.equal(premiumRes.reason, "PREMIUM_ACTIVE");

    // 6. Expired Premium returns to normal rules using latest completed booking (including during Premium)
    const expiredSub = UserSubscription.createInitial({
        userId,
        planSnapshot: {
            planId: oid(),
            code: "premium-90-days",
            name: "RoadAssist Premium",
            pricePaise: 29900,
            durationDays: 90,
            currency: "INR",
        },
        startsAt: new Date(now.getTime() - 100 * MS_PER_DAY),
        latestPaymentId: oid(),
    });
    const postExpiry = ScheduledBookingEligibilityPolicy.evaluate({
        subscription: expiredSub,
        latestCompletedBookingAt: completed10dAgo,
        activeScheduledBooking: null,
        now,
    });
    assert.equal(postExpiry.eligible, false);
    assert.equal(postExpiry.reason, "BOOKING_COOLDOWN_ACTIVE");
});

test("UserSubscription payment verification, idempotency, platform revenue wallet credit, reconciliation, and webhook", async () => {
    const userRepo = new InMemoryUserRepo();
    const planRepo = new InMemoryPlanRepo();
    const subRepo = new InMemoryUserSubRepo();
    const payRepo = new InMemoryUserSubPaymentRepo();
    const walletRepo = new InMemoryWalletRepo();
    const walletTxRepo = new InMemoryWalletTxRepo();
    const txManager = new InMemoryTxManager();
    const gateway = new MockGateway();

    const userId = oid();
    userRepo.users.set(userId, new User("Test User", "u@test.com", "9999999999", "hash", ["user"], userId));

    const createPlanUC = new CreateUserSubscriptionPlanUseCase(planRepo);
    const plan = await createPlanUC.execute(oid(), {
        code: "premium-90-days",
        name: "RoadAssist Premium",
        pricePaise: 29900,
        durationDays: 90,
    });

    const createOrderUC = new CreateUserSubscriptionOrderUseCase(userRepo, planRepo, subRepo, payRepo, gateway);
    const order1 = await createOrderUC.execute(userId, plan.id);
    assert.equal(order1.amountInPaise, 29900);
    assert.equal(order1.purchaseType, "initial");
    assert.equal(order1.reusedExistingOrder, false);

    // Double-click reuses active checkout
    const order1Reuse = await createOrderUC.execute(userId, plan.id);
    assert.equal(order1Reuse.reusedExistingOrder, true);
    assert.equal(order1Reuse.orderId, order1.orderId);

    const settlementHelper = new UserSubscriptionSettlementHelper(
        userRepo,
        subRepo,
        payRepo,
        txManager,
        walletRepo,
        walletTxRepo
    );
    const verifyUC = new VerifyUserSubscriptionPaymentUseCase(payRepo, subRepo, gateway, settlementHelper);

    // Invalid signature rejected
    await assert.rejects(
        () => verifyUC.execute(userId, {
            razorpayOrderId: order1.orderId,
            razorpayPaymentId: "pay_1",
            razorpaySignature: "wrong_sig",
        }),
        BadRequest
    );

    // Valid verification activates subscription and credits SYSTEM:PLATFORM_REVENUE once
    const sig = gateway.sign(order1.orderId, "pay_1");
    const verified = await verifyUC.execute(userId, {
        razorpayOrderId: order1.orderId,
        razorpayPaymentId: "pay_1",
        razorpaySignature: sig,
    });
    assert.equal(verified.activated, true);
    assert.equal(verified.alreadyProcessed, false);
    assert.equal(verified.subscription?.status, "active");

    // Duplicate verification + webhook delivery are idempotent (no double revenue or double extension)
    const dupVerify = await verifyUC.execute(userId, {
        razorpayOrderId: order1.orderId,
        razorpayPaymentId: "pay_1",
        razorpaySignature: sig,
    });
    assert.equal(dupVerify.alreadyProcessed, true);

    const platformWallet = await walletRepo.findByOwnerKey(SYSTEM_PLATFORM_REVENUE_OWNER_KEY);
    assert.equal(platformWallet?.availableBalancePaise, 29900);
    assert.equal(walletTxRepo.entries.length, 1);
    assert.equal(walletTxRepo.entries[0]?.type, "USER_SUBSCRIPTION_REVENUE_CREDITED");
    assert.equal(walletTxRepo.entries[0]?.referenceType, "user_subscription_payment");

    // Webhook payment.captured idempotency
    const stubBookingRepo = {
        async findById() { return null; },
    } as unknown as IBookingRepository;
    const stubPayRepo = {
        async findByRazorpayOrderId() { return null; },
        async findByRazorpayPaymentId() { return null; },
    } as unknown as IPaymentRepository;
    const webhookUC = new HandlePaymentWebhookUseCase(
        stubBookingRepo,
        stubPayRepo,
        gateway,
        new PaymentSettlementHelper(stubBookingRepo, stubPayRepo, gateway, txManager),
        undefined,
        undefined,
        undefined,
        undefined,
        payRepo,
        settlementHelper
    );

    const webhookPayload = {
        event: "payment.captured",
        payload: {
            payment: {
                entity: {
                    id: "pay_1",
                    order_id: order1.orderId,
                    amount: 29900,
                    currency: "INR",
                    status: "captured",
                },
            },
        },
    };
    const rawBody = Buffer.from(JSON.stringify(webhookPayload));
    const webhookSig = crypto.createHmac("sha256", gateway.webhookSecret).update(rawBody).digest("hex");
    const whResult = await webhookUC.execute(rawBody, webhookSig, webhookPayload);
    assert.equal(whResult.processed, true);
    assert.equal(walletTxRepo.entries.length, 1);

    // Inactive plan blocks new order creation
    const statusUC = new UpdateUserSubscriptionPlanStatusUseCase(planRepo);
    await statusUC.execute(plan.id, false);
    await assert.rejects(() => createOrderUC.execute(userId, plan.id), BadRequest);

    // Amount mismatch flags payment as requires_reconciliation
    await statusUC.execute(plan.id, true);
    const renewalOrder = await createOrderUC.execute(userId, plan.id);
    assert.equal(renewalOrder.purchaseType, "renewal");
    gateway.fetchedAmountOverride = 100;
    const badSig = gateway.sign(renewalOrder.orderId, "pay_mismatch");
    await assert.rejects(
        () => verifyUC.execute(userId, {
            razorpayOrderId: renewalOrder.orderId,
            razorpayPaymentId: "pay_mismatch",
            razorpaySignature: badSig,
        }),
        ConflictError
    );
    const flagged = await payRepo.findByRazorpayOrderId(renewalOrder.orderId);
    assert.equal(flagged?.status, "requires_reconciliation");
});

test("Route & isolation audit: user-subscriptions requires user, superadmin routes require superadmin, emergency untouched", () => {
    const userSubRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/userSubscriptionRoutes.ts"),
        "utf8"
    );
    assert.match(userSubRoutesSrc, /authorizeRoles\("user"\)/);
    assert.doesNotMatch(userSubRoutesSrc, /adminEntitlement/);

    const superAdminRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/superAdminRoutes.ts"),
        "utf8"
    );
    assert.match(superAdminRoutesSrc, /\/user-subscription-plans/);
    assert.match(superAdminRoutesSrc, /\/user-subscriptions/);

    const bookingRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/bookingRoutes.ts"),
        "utf8"
    );
    assert.ok(
        bookingRoutesSrc.indexOf('"/eligibility"') < bookingRoutesSrc.indexOf('"/:bookingId"'),
        "/eligibility must be registered before /:bookingId"
    );

    const emergencyRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/emergencyRequestRoute.ts"),
        "utf8"
    );
    assert.doesNotMatch(emergencyRoutesSrc, /subscription|entitlement/i);
});

