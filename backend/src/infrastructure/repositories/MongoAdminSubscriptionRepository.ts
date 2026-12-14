import { Types } from "mongoose";
import { AdminSubscriptionMapper } from "../../application/mappers/AdminSubscriptionMapper.ts";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type { AdminSubscription } from "../../domain/adminSubscription/AdminSubscription.ts";
import type {
    ExtendAdminSubscriptionValidityParams,
    IAdminSubscriptionRepository,
} from "../../domain/repositories/IAdminSubscriptionRepository.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.ts";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.ts";
import {
    AdminSubscriptionModel,
    type AdminSubscriptionSchemaDoc,
} from "../databases/models/AdminSubscriptionModel.ts";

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

export class MongoAdminSubscriptionRepository
    implements IAdminSubscriptionRepository
{
    async findByUserId(
        userId: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const doc = await AdminSubscriptionModel.findOne({
            userId: new Types.ObjectId(userId),
        })
            .session(session ?? null)
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.subscriptionToDomain(
                  doc as AdminSubscriptionSchemaDoc
              )
            : null;
    }

    async findByUserIds(
        userIds: string[]
    ): Promise<Map<string, AdminSubscription>> {
        const validIds = userIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        const result = new Map<string, AdminSubscription>();
        if (validIds.length === 0) {
            return result;
        }

        const docs = await AdminSubscriptionModel.find({
            userId: { $in: validIds },
        })
            .lean()
            .exec();

        for (const doc of docs) {
            const sub = AdminSubscriptionMapper.subscriptionToDomain(
                doc as AdminSubscriptionSchemaDoc
            );
            result.set(sub.userId, sub);
        }

        return result;
    }

    async findById(
        id: string,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const doc = await AdminSubscriptionModel.findById(id)
            .session(session ?? null)
            .lean()
            .exec();

        return doc
            ? AdminSubscriptionMapper.subscriptionToDomain(
                  doc as AdminSubscriptionSchemaDoc
              )
            : null;
    }

    async createInitial(
        subscription: AdminSubscription,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription> {
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        try {
            const created = await AdminSubscriptionModel.create(
                [
                    {
                        userId: new Types.ObjectId(subscription.userId),
                        applicationId: new Types.ObjectId(
                            subscription.applicationId
                        ),
                        planId: new Types.ObjectId(subscription.planId),
                        planSnapshot: subscription.planSnapshot,
                        startsAt: subscription.startsAt,
                        expiresAt: subscription.expiresAt,
                        ...(subscription.latestPaymentId !== undefined
                            ? {
                                  latestPaymentId: new Types.ObjectId(
                                      subscription.latestPaymentId
                                  ),
                              }
                            : {}),
                    },
                ],
                session ? { session } : undefined
            );

            const first = created[0];
            if (!first) {
                throw new Error("Failed to persist Admin subscription");
            }

            return AdminSubscriptionMapper.subscriptionToDomain(
                first.toObject() as AdminSubscriptionSchemaDoc
            );
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw new AppError(
                    "An Admin subscription record already exists for this user",
                    HttpStatusCode.CONFILCT,
                    "ADMIN_SUBSCRIPTION_ALREADY_EXISTS"
                );
            }
            throw error;
        }
    }

    async extendValidity(
        params: ExtendAdminSubscriptionValidityParams,
        transaction?: ITransactionContext
    ): Promise<AdminSubscription | null> {
        if (
            !Types.ObjectId.isValid(params.subscriptionId) ||
            !Types.ObjectId.isValid(params.planId) ||
            !Types.ObjectId.isValid(params.latestPaymentId)
        ) {
            return null;
        }
        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const updated = await AdminSubscriptionModel.findOneAndUpdate(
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
            { new: true, runValidators: true, ...(session ? { session } : {}) }
        )
            .lean()
            .exec();

        return updated
            ? AdminSubscriptionMapper.subscriptionToDomain(
                  updated as AdminSubscriptionSchemaDoc
              )
            : null;
    }
}

