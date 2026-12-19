import { Types } from "mongoose";
import { UserSubscription } from "../../domain/userSubscription/UserSubscription.js";
import {
    UserSubscriptionPayment,
    type UserSubscriptionPaymentStatus,
    type UserSubscriptionPurchaseType,
} from "../../domain/userSubscription/UserSubscriptionPayment.js";
import type {
    ExtendUserSubscriptionValidityParams,
    IUserSubscriptionRepository,
    PaginatedUserSubscriptionsFilter,
    PaginatedUserSubscriptionsResult,
} from "../../domain/repositories/IUserSubscriptionRepository.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";
import {
    UserSubscriptionModel,
    type IUserSubscriptionDocument,
} from "../databases/models/UserSubscriptionModel.js";
import { UserSubscriptionPaymentModel } from "../databases/models/UserSubscriptionPaymentModel.js";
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

function mapSubscriptionToDomain(
    doc: IUserSubscriptionDocument
): UserSubscription {
    return new UserSubscription({
        id: doc._id.toString(),
        userId: doc.userId.toString(),
        planId: doc.planId.toString(),
        planSnapshot: {
            planId: doc.planSnapshot.planId,
            code: doc.planSnapshot.code,
            name: doc.planSnapshot.name,
            pricePaise: doc.planSnapshot.pricePaise,
            durationDays: doc.planSnapshot.durationDays,
            currency: doc.planSnapshot.currency,
        },
        latestPaymentId: doc.latestPaymentId
            ? doc.latestPaymentId.toString()
            : undefined,
        startsAt: doc.startsAt,
        expiresAt: doc.expiresAt,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    });
}

export class MongoUserSubscriptionRepository
    implements IUserSubscriptionRepository
{
    async findByUserId(
        userId: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscription | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }
        const session = extractSession(transaction);
        const doc = await UserSubscriptionModel.findOne({
            userId: new Types.ObjectId(userId),
        }).session(session ?? null);

        return doc ? mapSubscriptionToDomain(doc) : null;
    }

    async findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<UserSubscription | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }
        const session = extractSession(transaction);
        const doc = await UserSubscriptionModel.findById(id).session(
            session ?? null
        );
        return doc ? mapSubscriptionToDomain(doc) : null;
    }

    async createInitial(
        subscription: UserSubscription,
        transaction?: ITransactionContext
    ): Promise<UserSubscription> {
        const session = extractSession(transaction);
        try {
            const created = await UserSubscriptionModel.create(
                [
                    {
                        userId: new Types.ObjectId(subscription.userId),
                        planId: new Types.ObjectId(subscription.planId),
                        planSnapshot: subscription.planSnapshot,
                        ...(subscription.latestPaymentId
                            ? {
                                  latestPaymentId: new Types.ObjectId(
                                      subscription.latestPaymentId
                                  ),
                              }
                            : {}),
                        startsAt: subscription.startsAt,
                        expiresAt: subscription.expiresAt,
                    },
                ],
                session ? { session } : {}
            );
            const doc = created[0];
            if (!doc) {
                throw new Error("Failed to persist initial user subscription");
            }
            return mapSubscriptionToDomain(doc);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    "User subscription already exists",
                    "USER_SUBSCRIPTION_ALREADY_EXISTS"
                );
            }
            throw error;
        }
    }

    async extendValidity(
        params: ExtendUserSubscriptionValidityParams,
        transaction?: ITransactionContext
    ): Promise<UserSubscription | null> {
        if (!Types.ObjectId.isValid(params.subscriptionId)) {
            return null;
        }
        const session = extractSession(transaction);

        const doc = await UserSubscriptionModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.subscriptionId),
                expiresAt: params.expectedExpiresAt,
            },
            {
                $set: {
                    expiresAt: params.newExpiresAt,
                    planId: new Types.ObjectId(params.planId),
                    planSnapshot: params.planSnapshot,
                    latestPaymentId: new Types.ObjectId(params.latestPaymentId),
                },
            },
            {
                returnDocument: "after",
                runValidators: true,
                ...(session ? { session } : {}),
            }
        );

        return doc ? mapSubscriptionToDomain(doc) : null;
    }

    async findPaginatedForSuperAdmin(
        filter: PaginatedUserSubscriptionsFilter
    ): Promise<PaginatedUserSubscriptionsResult> {
        const now = new Date();
        const query: Record<string, unknown> = {};

        if (filter.searchUserIds !== undefined) {
            const validIds = filter.searchUserIds
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
            query.userId = { $in: validIds };
        }

        if (filter.status === "active") {
            query.startsAt = { $lte: now };
            query.expiresAt = { $gt: now };
        } else if (filter.status === "expired") {
            query.expiresAt = { $lte: now };
        }

        const skip = (filter.page - 1) * filter.limit;
        const [docs, total] = await Promise.all([
            UserSubscriptionModel.find(query)
                .sort({ expiresAt: -1, createdAt: -1 })
                .skip(skip)
                .limit(filter.limit),
            UserSubscriptionModel.countDocuments(query),
        ]);

        return {
            items: docs.map(mapSubscriptionToDomain),
            total,
        };
    }

    async findLatestPaymentsBySubscriptionIds(
        paymentIds: string[]
    ): Promise<Map<string, UserSubscriptionPayment>> {
        const validIds = paymentIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        const result = new Map<string, UserSubscriptionPayment>();
        if (validIds.length === 0) {
            return result;
        }

        const docs = await UserSubscriptionPaymentModel.find({
            _id: { $in: validIds },
        });

        for (const doc of docs) {
            result.set(
                doc._id.toString(),
                new UserSubscriptionPayment({
                    id: doc._id.toString(),
                    userId: doc.userId.toString(),
                    subscriptionId: doc.subscriptionId?.toString(),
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
                })
            );
        }

        return result;
    }
}

