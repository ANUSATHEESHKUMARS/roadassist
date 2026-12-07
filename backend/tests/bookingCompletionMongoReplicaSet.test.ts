import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose, { Types } from "mongoose";

import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../src/application/constants/walletConfig.js";
import { CompleteMechanicBookingUseCase } from "../src/application/useCase/booking/CompleteMechanicBookingUseCase.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { Payment } from "../src/domain/User/entities/Payment.js";
import { PaymentAllocation } from "../src/domain/User/entities/PaymentAllocation.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import { MongoTransactionManager } from "../src/infrastructure/databases/MongoTransactionManager.js";
import { BookingModel } from "../src/infrastructure/databases/models/BookingModel.js";
import { PaymentAllocationModel } from "../src/infrastructure/databases/models/PaymentAllocationModel.js";
import { PaymentModel } from "../src/infrastructure/databases/models/PaymentModel.js";
import { WalletModel } from "../src/infrastructure/databases/models/WalletModel.js";
import { WalletTransactionModel } from "../src/infrastructure/databases/models/WalletTransactionModel.js";
import { BookingRepository } from "../src/infrastructure/repositories/BookingRepository.js";
import { MongoWalletRepository } from "../src/infrastructure/repositories/MongoWalletRepository.js";
import { MongoWalletTransactionRepository } from "../src/infrastructure/repositories/MongoWalletTransactionRepository.js";
import { PaymentRepository } from "../src/infrastructure/repositories/PaymentRepository.js";

test("Real MongoDB replica-set Stage 4 completion, concurrency, unique-key abort & rollback", async (t) => {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        t.skip("MONGO_URI is not configured; skipping live replica-set test");
        return;
    }

    try {
        await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 4000 });
        const hello = await mongoose.connection.db?.admin().command({ hello: 1 });
        if (!hello?.setName) {
            await mongoose.disconnect();
            t.skip("Configured MongoDB instance is not a replica set");
            return;
        }
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        t.skip(`MongoDB replica set unreachable (${msg})`);
        return;
    }

    const bookingRepo = new BookingRepository();
    const paymentRepo = new PaymentRepository();
    const walletRepo = new MongoWalletRepository();
    const walletTxRepo = new MongoWalletTransactionRepository();
    const txManager = new MongoTransactionManager();

    const completeUseCase = new CompleteMechanicBookingUseCase(
        bookingRepo,
        paymentRepo,
        paymentRepo,
        walletRepo,
        walletTxRepo,
        txManager
    );

    const createdBookingIds: Types.ObjectId[] = [];
    const createdPaymentIds: Types.ObjectId[] = [];
    const createdAllocationIds: Types.ObjectId[] = [];
    const createdWalletIds: Types.ObjectId[] = [];
    const createdIdempotencyKeys: string[] = [];
    const systemWalletDeltas: Array<{
        walletId: Types.ObjectId;
        amountPaise: number;
        releasedToAvailable: boolean;
    }> = [];

    const seedScenario = async (mechanicId: string) => {
        const booking = await bookingRepo.create(
            Booking.create({
                userId: new Types.ObjectId().toString(),
                vehicleId: new Types.ObjectId().toString(),
                mechanicId,
                bookingType: "scheduled",
                serviceType: "ReplicaSet Integration Test",
                serviceAddress: "Test Kochi",
                scheduledDate: new Date(Date.now() + 86400000),
                slot: "morning",
                bookingAmount: 800,
                status: "in_progress",
                confirmedAt: new Date(),
                startedAt: new Date(),
            })
        );
        createdBookingIds.push(new Types.ObjectId(booking.id!));

        const orderId = `order_rs_${booking.id!}`;
        const payment = await paymentRepo.create(
            Payment.create({
                bookingId: booking.id!,
                userId: booking.userId,
                mechanicId,
                amount: 800,
                amountPaise: 80000,
                currency: "INR",
                razorpayOrderId: orderId,
                razorpayPaymentId: `pay_rs_${booking.id!}`,
                status: "paid",
                idempotencyKey: `${booking.id!}:${orderId}`,
                paidAt: new Date(),
            })
        );
        createdPaymentIds.push(new Types.ObjectId(payment.id!));
        await bookingRepo.attachPaymentId(booking.id!, payment.id!);

        const allocation = await paymentRepo.createAllocation(
            PaymentAllocation.create({
                paymentId: payment.id!,
                bookingId: booking.id!,
                mechanicId,
                totalAmount: 800,
                superAdminShare: 60,
                adminShare: 40,
                mechanicShare: 700,
                currency: "INR",
                status: "allocated",
                settlementStatus: "pending_wallet_credited",
                allocatedAt: new Date(),
            })
        );
        createdAllocationIds.push(new Types.ObjectId(allocation.id!));

        const legs: Array<{
            ownerType: "user" | "system";
            ownerRole: "mechanic" | "admin" | "platform_revenue";
            ownerKey: string;
            ownerId?: string;
            isWithdrawable: boolean;
            paise: number;
        }> = [
                {
                    ownerType: "user",
                    ownerRole: "mechanic",
                    ownerKey: `USER:${mechanicId}`,
                    ownerId: mechanicId,
                    isWithdrawable: true,
                    paise: 70000,
                },
                {
                    ownerType: "system",
                    ownerRole: "admin",
                    ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
                    isWithdrawable: true,
                    paise: 4000,
                },
                {
                    ownerType: "system",
                    ownerRole: "platform_revenue",
                    ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                    isWithdrawable: false,
                    paise: 6000,
                },
            ];

        for (const leg of legs) {
            const existing = await walletRepo.findByOwner(
                leg.ownerRole,
                leg.ownerKey
            );
            const wallet = await walletRepo.findOrCreateWallet({
                ownerType: leg.ownerType,
                ownerRole: leg.ownerRole,
                ownerKey: leg.ownerKey,
                isWithdrawable: leg.isWithdrawable,
                ...(leg.ownerId !== undefined ? { ownerId: leg.ownerId } : {}),
            });
            const isNewlyCreated = !existing && Boolean(wallet.id);
            if (isNewlyCreated) {
                createdWalletIds.push(new Types.ObjectId(wallet.id));
            }
            const before = await walletRepo.findById(wallet.id!);
            const mut = await walletRepo.creditPendingBalance(
                wallet.id!,
                leg.paise
            );
            if (!isNewlyCreated && wallet.id) {
                systemWalletDeltas.push({
                    walletId: new Types.ObjectId(wallet.id),
                    amountPaise: leg.paise,
                    releasedToAvailable: false,
                });
            }
            const pendingKey = `booking_pending:${allocation.id!}:${leg.ownerKey}:pending`;
            createdIdempotencyKeys.push(pendingKey);
            await walletTxRepo.createEntry(
                WalletTransaction.create({
                    walletId: wallet.id!,
                    ownerType: leg.ownerType,
                    ownerRole: leg.ownerRole,
                    ownerKey: leg.ownerKey,
                    type: "BOOKING_EARNING_PENDING",
                    direction: "credit",
                    balanceBucket: "pending",
                    amountPaise: leg.paise,
                    currency: "INR",
                    previousBalancePaise: before?.pendingBalancePaise ?? 0,
                    newBalancePaise: mut.newBalancePaise,
                    status: "posted",
                    referenceType: "payment_allocation",
                    referenceId: allocation.id!,
                    bookingId: booking.id!,
                    paymentId: payment.id!,
                    allocationId: allocation.id!,
                    idempotencyKey: pendingKey,
                    description: "Replica-set seeded Stage 3 pending credit",
                    ...(leg.ownerId !== undefined
                        ? { ownerId: leg.ownerId }
                        : {}),
                })
            );
            createdIdempotencyKeys.push(
                `booking_release:${allocation.id!}:${leg.ownerKey}:pending`,
                `booking_release:${allocation.id!}:${leg.ownerKey}:available`
            );
        }

        return { booking, payment, allocation };
    };

    try {
        await Promise.all([
            WalletModel.syncIndexes(),
            WalletTransactionModel.syncIndexes(),
        ]);

        // 1. Real concurrent completion on synthetic mechanic booking
        const mechA = new Types.ObjectId().toString();
        const scA = await seedScenario(mechA);
        const concurrentResults = await Promise.allSettled([
            completeUseCase.execute(mechA, scA.booking.id!),
            completeUseCase.execute(mechA, scA.booking.id!),
        ]);
        assert.equal(
            concurrentResults.filter((r) => r.status === "fulfilled").length,
            1
        );
        assert.equal(
            concurrentResults.filter((r) => r.status === "rejected").length,
            1
        );

        const mechWalletA = await walletRepo.findByOwner(
            "mechanic",
            `USER:${mechA}`
        );
        assert.equal(mechWalletA?.pendingBalancePaise, 0);
        assert.equal(mechWalletA?.availableBalancePaise, 70000);
        const allocA = await paymentRepo.findAllocationByBookingId(
            scA.booking.id!
        );
        assert.equal(allocA?.status, "allocated");
        assert.equal(allocA?.settlementStatus, "settled");

        // Mark Scenario A pre-existing system wallet deltas as released (available) for finally cleanup
        for (const entry of systemWalletDeltas) {
            entry.releasedToAvailable = true;
        }

        // 2. Real multi-document rollback triggered by duplicate idempotencyKey E11000
        const mechB = new Types.ObjectId().toString();
        const scB = await seedScenario(mechB);
        const mechWalletB = await walletRepo.findByOwner(
            "mechanic",
            `USER:${mechB}`
        );
        const collisionKey = `booking_release:${scB.allocation.id!}:USER:${mechB}:available`;
        await walletTxRepo.createEntry(
            WalletTransaction.create({
                walletId: mechWalletB!.id!,
                ownerType: "user",
                ownerId: mechB,
                ownerRole: "mechanic",
                ownerKey: `USER:${mechB}`,
                type: "BOOKING_EARNING_RELEASED",
                direction: "credit",
                balanceBucket: "available",
                amountPaise: 1,
                currency: "INR",
                previousBalancePaise: 0,
                newBalancePaise: 1,
                status: "posted",
                referenceType: "payment_allocation",
                referenceId: scB.allocation.id!,
                idempotencyKey: collisionKey,
                description: "Pre-existing colliding key to force rollback",
            })
        );

        await assert.rejects(() =>
            completeUseCase.execute(mechB, scB.booking.id!)
        );

        const bookingBAfter = await bookingRepo.findById(scB.booking.id!);
        const allocBAfter = await paymentRepo.findAllocationByBookingId(
            scB.booking.id!
        );
        const mechWalletBAfter = await walletRepo.findByOwner(
            "mechanic",
            `USER:${mechB}`
        );
        assert.equal(bookingBAfter?.status, "in_progress");
        assert.equal(allocBAfter?.settlementStatus, "pending_wallet_credited");
        assert.equal(mechWalletBAfter?.pendingBalancePaise, 70000);
        assert.equal(mechWalletBAfter?.availableBalancePaise, 0);
    } finally {
        if (createdIdempotencyKeys.length > 0) {
            await WalletTransactionModel.collection
                .deleteMany({ idempotencyKey: { $in: createdIdempotencyKeys } })
                .catch(() => undefined);
        }
        if (createdAllocationIds.length > 0) {
            await PaymentAllocationModel.deleteMany({
                _id: { $in: createdAllocationIds },
            }).catch(() => undefined);
        }
        if (createdPaymentIds.length > 0) {
            await PaymentModel.deleteMany({
                _id: { $in: createdPaymentIds },
            }).catch(() => undefined);
        }
        if (createdBookingIds.length > 0) {
            await BookingModel.deleteMany({
                _id: { $in: createdBookingIds },
            }).catch(() => undefined);
        }
        for (const entry of systemWalletDeltas) {
            await WalletModel.findByIdAndUpdate(entry.walletId, {
                $inc: entry.releasedToAvailable
                    ? {
                        availableBalancePaise: -entry.amountPaise,
                        totalEarningsPaise: -entry.amountPaise,
                    }
                    : {
                        pendingBalancePaise: -entry.amountPaise,
                        totalEarningsPaise: -entry.amountPaise,
                    },
            }).catch(() => undefined);
        }
        if (createdWalletIds.length > 0) {
            await WalletModel.deleteMany({
                _id: { $in: createdWalletIds },
            }).catch(() => undefined);
        }
        await mongoose.disconnect().catch(() => undefined);
    }
});
