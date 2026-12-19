import { Types } from "mongoose";
import {
    UserSubscriptionPayment,
    type UserSubscriptionPaymentStatus,
    type UserSubscriptionPurchaseType,
} from "../../domain/userSubscription/UserSubscriptionPayment.js";
import type {
    IUserSubscriptionPaymentRepository,
    MarkUserSubscriptionPaymentCapturedParams,
    MarkUserSubscriptionPaymentNonActivatedParams,
    PaginatedUserSubscriptionPaymentsFilter,
    PaginatedUserSubscriptionPaymentsResult,
} from "../../domain/repositories/IUserSubscriptionPaymentRepository.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";
import {
    UserSubscriptionPaymentModel,
    type IUserSubscriptionPaymentDocument,
} from "../databases/models/UserSubscriptionPaymentModel.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";

function extractSession(transaction?: ITransactionContext) {
    return transaction instanceof MongoTransactionContext
        ? transaction.session
        : undefined;
}

function isDuplicateKeyError(error: unknown): boolean {
    if (!error || typeof error !== "object") {
        return false;
    }
    const errRecord = error as { code?: number; name?: string; message?: string };
    return (
        errRecord.code === 11000 ||
        (errRecord.name === "MongoServerError" &&
            typeof errRecord.message === "string" &&
            errRecord.message.includes("E11000"))
    );
}

function mapPaymentToDomain(
    doc: IUserSubscriptionPaymentDocument
): UserSubscriptionPayment {
    return new UserSubscriptionPayment({
        id: doc._id.toString(),
        userId: doc.userId.toString(),
        subscriptionId: doc.subscriptionId
            ? doc.subscriptionId.toString()
            : undefined,
        planId: doc.planId.toString(),
        planSnapshot: {
            planId: doc.planSnapshot.planId,
            code: doc.planSnapshot.code,
            name: doc.planSnapshot.name,
            pricePaise: doc.planSnapshot.pricePaise,
            durationDays: doc.planSnapshot.durationDays,
            currency: doc.planSnapshot.currency,
        },
        purchaseType: doc.purchaseType as UserSubscriptionPurchaseType,
        amountInPaise: doc.amountInPaise,
        currency: doc.currency,
        razorpayOrderId: doc.razorpayOrderId,
        razorpayPaymentId: doc.razorpayPaymentId,
        razorpaySignature: doc.razorpaySignature,
        idempotencyKey: doc.idempotencyKey,
        status: doc.status as UserSubscriptionPaymentStatus,
        checkoutExpiresAt: doc.checkoutExpiresAt,
        failureReason: doc.failureReason,
        paidAt: doc.paidAt,
        processedAt: doc.processedAt,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    });
}

export class MongoUserSubscriptionPaymentRepository
    implements IUserSubscriptionPaymentRepository
{
    async create(
        payment: UserSubscriptionPayment,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment> {
        const session = extractSession(transaction);
        try {
            const created = await UserSubscriptionPaymentModel.create(
                [
                    {
                        userId: new Types.ObjectId(payment.userId),
                        ...(payment.subscriptionId
                            ? {
                                  subscriptionId: new Types.ObjectId(
                                      payment.subscriptionId
                                  ),
                              }
                            : {}),
                        planId: new Types.ObjectId(payment.planId),
                        planSnapshot: payment.planSnapshot,
                        purchaseType: payment.purchaseType,
                        amountInPaise: payment.amountInPaise,
                        currency: payment.currency,
                        razorpayOrderId: payment.razorpayOrderId,
                        ...(payment.razorpayPaymentId
                            ? { razorpayPaymentId: payment.razorpayPaymentId }
                            : {}),
                        ...(payment.razorpaySignature
                            ? { razorpaySignature: payment.razorpaySignature }
                            : {}),
                        idempotencyKey: payment.idempotencyKey,
                        status: payment.status,
                        checkoutExpiresAt: payment.checkoutExpiresAt,
                        ...(payment.failureReason
                            ? { failureReason: payment.failureReason }
                            : {}),
                    },
                ],
                session ? { session } : {}
            );
            const doc = created[0];
            if (!doc) {
                throw new Error(
                    "Failed to persist user subscription payment record"
                );
            }
            return mapPaymentToDomain(doc);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "Duplicate user subscription payment order detected",
                    "DUPLICATE_SUBSCRIPTION_PAYMENT"
                );
            }
            throw error;
        }
    }

    async findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }
        const session = extractSession(transaction);
        const doc = await UserSubscriptionPaymentModel.findById(id).session(
            session ?? null
        );
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findByRazorpayOrderId(
        razorpayOrderId: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null> {
        const session = extractSession(transaction);
        const doc = await UserSubscriptionPaymentModel.findOne({
            razorpayOrderId: razorpayOrderId.trim(),
        }).session(session ?? null);
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findByRazorpayPaymentId(
        razorpayPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null> {
        const session = extractSession(transaction);
        const doc = await UserSubscriptionPaymentModel.findOne({
            razorpayPaymentId: razorpayPaymentId.trim(),
        }).session(session ?? null);
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findActiveCheckoutByUserAndPlan(
        userId: string,
        planId: string,
        purchaseType: UserSubscriptionPurchaseType,
        now: Date
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(planId)) {
            return null;
        }
        const doc = await UserSubscriptionPaymentModel.findOne({
            userId: new Types.ObjectId(userId),
            planId: new Types.ObjectId(planId),
            purchaseType,
            status: "created",
            checkoutExpiresAt: { $gt: now },
        }).sort({ createdAt: -1 });
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findActiveCheckoutByUser(
        userId: string,
        now: Date
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }
        const doc = await UserSubscriptionPaymentModel.findOne({
            userId: new Types.ObjectId(userId),
            status: "created",
            checkoutExpiresAt: { $gt: now },
        }).sort({ createdAt: -1 });
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findLatestByUserId(
        userId: string
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }
        const doc = await UserSubscriptionPaymentModel.findOne({
            userId: new Types.ObjectId(userId),
        }).sort({ createdAt: -1 });
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedUserSubscriptionPaymentsResult> {
        if (!Types.ObjectId.isValid(userId)) {
            return { items: [], total: 0 };
        }
        const query = { userId: new Types.ObjectId(userId) };
        const skip = (page - 1) * limit;
        const [docs, total] = await Promise.all([
            UserSubscriptionPaymentModel.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            UserSubscriptionPaymentModel.countDocuments(query),
        ]);

        return {
            items: docs.map(mapPaymentToDomain),
            total,
        };
    }

    async markProcessedCaptured(
        params: MarkUserSubscriptionPaymentCapturedParams,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(params.paymentId)) {
            return null;
        }
        const session = extractSession(transaction);

        try {
            const doc = await UserSubscriptionPaymentModel.findOneAndUpdate(
                {
                    _id: new Types.ObjectId(params.paymentId),
                    status: {
                        $in: [
                            "created",
                            "failed",
                            "expired",
                            "requires_reconciliation",
                        ],
                    },
                },
                {
                    $set: {
                        status: "captured",
                        razorpayPaymentId: params.razorpayPaymentId,
                        ...(params.razorpaySignature
                            ? { razorpaySignature: params.razorpaySignature }
                            : {}),
                        subscriptionId: new Types.ObjectId(
                            params.subscriptionId
                        ),
                        paidAt: params.paidAt,
                        processedAt: params.processedAt,
                    },
                    $unset: {
                        failureReason: 1,
                    },
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                    ...(session ? { session } : {}),
                }
            );
            return doc ? mapPaymentToDomain(doc) : null;
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "Razorpay payment ID is already recorded against another subscription payment",
                    "DUPLICATE_RAZORPAY_PAYMENT"
                );
            }
            throw error;
        }
    }

    async markNonActivatedState(
        params: MarkUserSubscriptionPaymentNonActivatedParams,
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(params.paymentId)) {
            return null;
        }
        const session = extractSession(transaction);

        const setFields: Record<string, unknown> = {
            status: params.targetStatus,
        };
        if (params.failureReason !== undefined) {
            setFields.failureReason = params.failureReason;
        }
        if (params.razorpayPaymentId !== undefined) {
            setFields.razorpayPaymentId = params.razorpayPaymentId;
        }
        if (params.razorpaySignature !== undefined) {
            setFields.razorpaySignature = params.razorpaySignature;
        }
        if (params.paidAt !== undefined) {
            setFields.paidAt = params.paidAt;
        }

        const doc = await UserSubscriptionPaymentModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.paymentId),
                status: { $in: ["created", "failed", "expired"] },
            },
            { $set: setFields },
            {
                returnDocument: "after",
                runValidators: true,
                ...(session ? { session } : {}),
            }
        );

        return doc ? mapPaymentToDomain(doc) : null;
    }

    async markRefundedState(
        params: { paymentId: string; failureReason: string },
        transaction?: ITransactionContext
    ): Promise<UserSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(params.paymentId)) {
            return null;
        }
        const session = extractSession(transaction);

        const doc = await UserSubscriptionPaymentModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.paymentId),
                status: {
                    $in: ["created", "captured", "requires_reconciliation"],
                },
            },
            {
                $set: {
                    status: "refunded",
                    failureReason: params.failureReason,
                },
            },
            {
                returnDocument: "after",
                runValidators: true,
                ...(session ? { session } : {}),
            }
        );
        return doc ? mapPaymentToDomain(doc) : null;
    }

    async findPaginatedForSuperAdmin(
        filter: PaginatedUserSubscriptionPaymentsFilter
    ): Promise<PaginatedUserSubscriptionPaymentsResult> {
        const query: Record<string, unknown> = {};
        if (filter.status) {
            query.status = filter.status;
        }
        if (filter.purchaseType) {
            query.purchaseType = filter.purchaseType;
        }
        if (filter.planId && Types.ObjectId.isValid(filter.planId)) {
            query.planId = new Types.ObjectId(filter.planId);
        }
        if (filter.userIds !== undefined) {
            const validIds = filter.userIds
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
            query.userId = { $in: validIds };
        }

        const skip = (filter.page - 1) * filter.limit;
        const [docs, total] = await Promise.all([
            UserSubscriptionPaymentModel.find(query)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(filter.limit),
            UserSubscriptionPaymentModel.countDocuments(query),
        ]);

        return {
            items: docs.map(mapPaymentToDomain),
            total,
        };
    }
}

