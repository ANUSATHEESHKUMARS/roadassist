import { Types } from "mongoose";
import { AdminSubscriptionMapper } from "../../application/mappers/AdminSubscriptionMapper.ts";
import { UserMapper } from "../../application/mappers/UserMapper.js";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type {
    AdminSubscriptionPayment,
    AdminSubscriptionPurchaseType,
} from "../../domain/adminSubscription/AdminSubscriptionPayment.ts";
import type { User } from "../../domain/User/entities/User.js";
import type {
    IAdminSubscriptionPaymentRepository,
    MarkSubscriptionPaymentCapturedParams,
    MarkSubscriptionPaymentNonActivatedParams,
    PaginatedSubscriptionPaymentsResult,
    SuperAdminPaginatedSubscriptionPaymentsResult,
    SuperAdminPaymentQueryCriteria,
    SuperAdminSubscriptionPaymentDetailRecord,
} from "../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.ts";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.ts";
import {
    AdminSubscriptionModel,
    type AdminSubscriptionSchemaDoc,
} from "../databases/models/AdminSubscriptionModel.ts";
import {
    AdminSubscriptionPaymentModel,
    type AdminSubscriptionPaymentSchemaDoc,
} from "../databases/models/AdminSubscriptionPaymentModel.ts";
import { type IUserDocuments, UserModel } from "../databases/models/UserModel.js";

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isMongoDuplicateKeyError(error: unknown): boolean {
    if (typeof error !== "object" || error === null) {
        return false;
    }
    const record = error as { code?: unknown; cause?: unknown };
    if (record.code === 11000) {
        return true;
    }
    return record.cause ? isMongoDuplicateKeyError(record.cause) : false;
}

export class MongoAdminSubscriptionPaymentRepository
    implements IAdminSubscriptionPaymentRepository
{
    async create(
        payment: AdminSubscriptionPayment,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment> {
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        try {
            const created = await AdminSubscriptionPaymentModel.create(
                [
                    {
                        userId: new Types.ObjectId(payment.userId),
                        ...(payment.applicationId !== undefined
                            ? {
                                  applicationId: new Types.ObjectId(
                                      payment.applicationId
                                  ),
                              }
                            : {}),
                        ...(payment.subscriptionId !== undefined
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
                        ...(payment.razorpayPaymentId !== undefined
                            ? { razorpayPaymentId: payment.razorpayPaymentId }
                            : {}),
                        ...(payment.razorpaySignature !== undefined
                            ? { razorpaySignature: payment.razorpaySignature }
                            : {}),
                        idempotencyKey: payment.idempotencyKey,
                        status: payment.status,
                        checkoutExpiresAt: payment.checkoutExpiresAt,
                        ...(payment.failureReason !== undefined
                            ? { failureReason: payment.failureReason }
                            : {}),
                    },
                ],
                session ? { session } : undefined
            );

            const first = created[0];
            if (!first) {
                throw new Error("Failed to persist Admin subscription payment");
            }

            return AdminSubscriptionMapper.paymentToDomain(
                first.toObject() as AdminSubscriptionPaymentSchemaDoc
            );
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw new AppError(
                    "Duplicate subscription payment order detected",
                    HttpStatusCode.CONFILCT,
                    "SUBSCRIPTION_PAYMENT_DUPLICATE"
                );
            }
            throw error;
        }
    }

    async findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const doc = await AdminSubscriptionPaymentModel.findById(id)
            .session(session ?? null)
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.paymentToDomain(
                  doc as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async findByRazorpayOrderId(
        razorpayOrderId: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null> {
        const trimmed = razorpayOrderId.trim();
        if (!trimmed) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const doc = await AdminSubscriptionPaymentModel.findOne({
            razorpayOrderId: trimmed,
        })
            .session(session ?? null)
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.paymentToDomain(
                  doc as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async findByRazorpayPaymentId(
        razorpayPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null> {
        const trimmed = razorpayPaymentId.trim();
        if (!trimmed) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const doc = await AdminSubscriptionPaymentModel.findOne({
            razorpayPaymentId: trimmed,
        })
            .session(session ?? null)
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.paymentToDomain(
                  doc as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async findActiveCheckoutByUserAndPlan(
        userId: string,
        planId: string,
        now: Date,
        purchaseType?: AdminSubscriptionPurchaseType
    ): Promise<AdminSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(planId)) {
            return null;
        }

        const doc = await AdminSubscriptionPaymentModel.findOne({
            userId: new Types.ObjectId(userId),
            planId: new Types.ObjectId(planId),
            ...(purchaseType !== undefined ? { purchaseType } : {}),
            status: "created",
            checkoutExpiresAt: { $gt: now },
        })
            .sort({ createdAt: -1 })
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.paymentToDomain(
                  doc as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async findLatestByUserId(
        userId: string
    ): Promise<AdminSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }

        const doc = await AdminSubscriptionPaymentModel.findOne({
            userId: new Types.ObjectId(userId),
        })
            .sort({ createdAt: -1 })
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.paymentToDomain(
                  doc as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async findHistoryByUserId(
        userId: string,
        page: number,
        limit: number
    ): Promise<PaginatedSubscriptionPaymentsResult> {
        if (!Types.ObjectId.isValid(userId)) {
            return { payments: [], total: 0 };
        }

        const filter = { userId: new Types.ObjectId(userId) };
        const skip = (page - 1) * limit;

        const [docs, total] = await Promise.all([
            AdminSubscriptionPaymentModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean()
                .exec(),
            AdminSubscriptionPaymentModel.countDocuments(filter),
        ]);

        return {
            payments: docs.map((d) =>
                AdminSubscriptionMapper.paymentToDomain(
                    d as AdminSubscriptionPaymentSchemaDoc
                )
            ),
            total,
        };
    }

    async markProcessedCaptured(
        params: MarkSubscriptionPaymentCapturedParams,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null> {
        if (
            !Types.ObjectId.isValid(params.paymentId) ||
            !Types.ObjectId.isValid(params.subscriptionId)
        ) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const updated = await AdminSubscriptionPaymentModel.findOneAndUpdate(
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
                    ...(params.razorpaySignature !== undefined
                        ? { razorpaySignature: params.razorpaySignature }
                        : {}),
                    subscriptionId: new Types.ObjectId(params.subscriptionId),
                    paidAt: params.paidAt,
                    processedAt: params.processedAt,
                },
                $unset: { failureReason: 1 },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        )
            .lean()
            .exec();

        return updated
            ? AdminSubscriptionMapper.paymentToDomain(
                  updated as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async markNonActivatedState(
        params: MarkSubscriptionPaymentNonActivatedParams,
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(params.paymentId)) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const updated = await AdminSubscriptionPaymentModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.paymentId),
                status: { $in: ["created", "failed", "expired"] },
            },
            {
                $set: {
                    status: params.targetStatus,
                    failureReason: params.failureReason.slice(0, 500),
                    ...(params.razorpayPaymentId !== undefined
                        ? { razorpayPaymentId: params.razorpayPaymentId }
                        : {}),
                    ...(params.paidAt !== undefined
                        ? { paidAt: params.paidAt }
                        : {}),
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        )
            .lean()
            .exec();

        return updated
            ? AdminSubscriptionMapper.paymentToDomain(
                  updated as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }

    async findPaginatedForSuperAdmin(
        criteria: SuperAdminPaymentQueryCriteria
    ): Promise<SuperAdminPaginatedSubscriptionPaymentsResult> {
        const filter: Record<string, unknown> = {};

        if (criteria.requiresReconciliation === true) {
            filter.status = "requires_reconciliation";
        } else if (criteria.status && criteria.status !== "all") {
            filter.status = criteria.status;
        } else if (criteria.requiresReconciliation === false) {
            filter.status = { $ne: "requires_reconciliation" };
        }

        if (criteria.planId && Types.ObjectId.isValid(criteria.planId)) {
            filter.planId = new Types.ObjectId(criteria.planId);
        }

        if (criteria.userId && Types.ObjectId.isValid(criteria.userId)) {
            filter.userId = new Types.ObjectId(criteria.userId);
        }

        if (criteria.purchaseType && criteria.purchaseType !== "all") {
            filter.purchaseType = criteria.purchaseType;
        }

        if (criteria.fromDate || criteria.toDate) {
            const createdAtRange: Record<string, Date> = {};
            if (criteria.fromDate) createdAtRange.$gte = criteria.fromDate;
            if (criteria.toDate) createdAtRange.$lte = criteria.toDate;
            filter.createdAt = createdAtRange;
        }

        const trimmedSearch = criteria.search?.trim();
        if (trimmedSearch) {
            const pattern = new RegExp(escapeRegex(trimmedSearch), "i");
            const matchingUsers = await UserModel.find(
                {
                    $or: [
                        { fullName: pattern },
                        { email: pattern },
                        { phoneNumber: pattern },
                    ],
                },
                { _id: 1 }
            )
                .limit(200)
                .lean()
                .exec();

            const matchedUserIds = matchingUsers.map((u) => u._id);
            const orConditions: Array<Record<string, unknown>> = [
                { razorpayOrderId: pattern },
                { razorpayPaymentId: pattern },
                { "planSnapshot.name": pattern },
                { "planSnapshot.code": pattern },
            ];
            if (matchedUserIds.length > 0) {
                orConditions.push({ userId: { $in: matchedUserIds } });
            }
            if (Types.ObjectId.isValid(trimmedSearch)) {
                const oid = new Types.ObjectId(trimmedSearch);
                orConditions.push({ _id: oid }, { userId: oid });
            }
            filter.$or = orConditions;
        }

        const skip = (criteria.page - 1) * criteria.limit;
        const [docs, total] = await Promise.all([
            AdminSubscriptionPaymentModel.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(criteria.limit)
                .lean()
                .exec(),
            AdminSubscriptionPaymentModel.countDocuments(filter),
        ]);

        const payments = docs.map((d) =>
            AdminSubscriptionMapper.paymentToDomain(
                d as AdminSubscriptionPaymentSchemaDoc
            )
        );

        const uniqueUserIds = Array.from(
            new Set(payments.map((p) => p.userId))
        )
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        const usersById = new Map<string, User>();
        if (uniqueUserIds.length > 0) {
            const userDocs = await UserModel.find({
                _id: { $in: uniqueUserIds },
            })
                .select("-password -googleId")
                .lean()
                .exec();

            for (const uDoc of userDocs) {
                const domainUser = UserMapper.toDomain(uDoc as IUserDocuments);
                if (domainUser.userId) {
                    usersById.set(domainUser.userId, domainUser);
                }
            }
        }

        return { payments, usersById, total };
    }

    async findByIdWithDetails(
        id: string
    ): Promise<SuperAdminSubscriptionPaymentDetailRecord | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const paymentDoc = await AdminSubscriptionPaymentModel.findById(
            new Types.ObjectId(id)
        )
            .lean()
            .exec();

        if (!paymentDoc) {
            return null;
        }

        const payment = AdminSubscriptionMapper.paymentToDomain(
            paymentDoc as AdminSubscriptionPaymentSchemaDoc
        );

        const [userDoc, subDoc] = await Promise.all([
            Types.ObjectId.isValid(payment.userId)
                ? UserModel.findById(new Types.ObjectId(payment.userId))
                      .select("-password -googleId")
                      .lean()
                      .exec()
                : Promise.resolve(null),
            payment.subscriptionId && Types.ObjectId.isValid(payment.subscriptionId)
                ? AdminSubscriptionModel.findById(
                      new Types.ObjectId(payment.subscriptionId)
                  )
                      .lean()
                      .exec()
                : Types.ObjectId.isValid(payment.userId)
                  ? AdminSubscriptionModel.findOne({
                        userId: new Types.ObjectId(payment.userId),
                    })
                        .lean()
                        .exec()
                  : Promise.resolve(null),
        ]);

        return {
            payment,
            user: userDoc ? UserMapper.toDomain(userDoc as IUserDocuments) : null,
            subscription: subDoc
                ? AdminSubscriptionMapper.subscriptionToDomain(
                      subDoc as AdminSubscriptionSchemaDoc
                  )
                : null,
        };
    }

    async countReconciliationRequired(): Promise<number> {
        return AdminSubscriptionPaymentModel.countDocuments({
            status: "requires_reconciliation",
        });
    }

    async countSuccessfulPayments(): Promise<number> {
        return AdminSubscriptionPaymentModel.countDocuments({
            status: "captured",
        });
    }

    async markRefundedState(
        params: {
            paymentId: string;
            note: string;
        },
        transaction?: ITransactionContext
    ): Promise<AdminSubscriptionPayment | null> {
        if (!Types.ObjectId.isValid(params.paymentId)) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const updated = await AdminSubscriptionPaymentModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.paymentId),
                status: {
                    $in: ["captured", "requires_reconciliation"],
                },
            },
            {
                $set: {
                    status: "refunded",
                    failureReason: params.note.slice(0, 500),
                },
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        )
            .lean()
            .exec();

        return updated
            ? AdminSubscriptionMapper.paymentToDomain(
                  updated as AdminSubscriptionPaymentSchemaDoc
              )
            : null;
    }
}

