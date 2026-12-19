import { Types } from "mongoose";
import {
    UserSubscriptionPlan,
    type UserSubscriptionCurrency,
} from "../../domain/userSubscription/UserSubscriptionPlan.js";
import type {
    IUserSubscriptionPlanRepository,
    UserSubscriptionPlanDetailsUpdate,
} from "../../domain/repositories/IUserSubscriptionPlanRepository.js";
import {
    UserSubscriptionPlanModel,
    type IUserSubscriptionPlanDocument,
} from "../databases/models/UserSubscriptionPlanModel.js";
import { ResourceConflictError } from "../../shared/errors/ResourceConflictError.js";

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

function mapPlanToDomain(
    doc: IUserSubscriptionPlanDocument
): UserSubscriptionPlan {
    return new UserSubscriptionPlan({
        id: doc._id.toString(),
        code: doc.code,
        name: doc.name,
        ...(doc.description !== undefined ? { description: doc.description } : {}),
        pricePaise: doc.pricePaise,
        currency: doc.currency as UserSubscriptionCurrency,
        durationDays: doc.durationDays,
        isActive: doc.isActive,
        createdBy: doc.createdBy ? doc.createdBy.toString() : null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    });
}

export class MongoUserSubscriptionPlanRepository
    implements IUserSubscriptionPlanRepository
{
    async create(plan: UserSubscriptionPlan): Promise<UserSubscriptionPlan> {
        try {
            const doc = await UserSubscriptionPlanModel.create({
                code: plan.code,
                name: plan.name,
                ...(plan.description !== undefined
                    ? { description: plan.description }
                    : {}),
                pricePaise: plan.pricePaise,
                currency: plan.currency,
                durationDays: plan.durationDays,
                isActive: plan.isActive,
                createdBy:
                    plan.createdBy && Types.ObjectId.isValid(plan.createdBy)
                        ? new Types.ObjectId(plan.createdBy)
                        : null,
            });
            return mapPlanToDomain(doc);
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new ResourceConflictError(
                    `Subscription plan code '${plan.code}' already exists`,
                    "PLAN_CODE_ALREADY_EXISTS"
                );
            }
            throw error;
        }
    }

    async findById(id: string): Promise<UserSubscriptionPlan | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }
        const doc = await UserSubscriptionPlanModel.findById(id);
        return doc ? mapPlanToDomain(doc) : null;
    }

    async findByCode(code: string): Promise<UserSubscriptionPlan | null> {
        const doc = await UserSubscriptionPlanModel.findOne({
            code: code.trim().toLowerCase(),
        });
        return doc ? mapPlanToDomain(doc) : null;
    }

    async findAll(): Promise<UserSubscriptionPlan[]> {
        const docs = await UserSubscriptionPlanModel.find().sort({
            durationDays: 1,
            createdAt: 1,
        });
        return docs.map(mapPlanToDomain);
    }

    async findActive(): Promise<UserSubscriptionPlan[]> {
        const docs = await UserSubscriptionPlanModel.find({
            isActive: true,
        }).sort({ durationDays: 1, createdAt: 1 });
        return docs.map(mapPlanToDomain);
    }

    async updateDetails(
        id: string,
        details: UserSubscriptionPlanDetailsUpdate
    ): Promise<UserSubscriptionPlan | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const setFields: Record<string, unknown> = {};
        const unsetFields: Record<string, 1> = {};

        if (details.name !== undefined) {
            setFields.name = details.name;
        }
        if (details.clearDescription) {
            unsetFields.description = 1;
        } else if (details.description !== undefined) {
            setFields.description = details.description;
        }
        if (details.pricePaise !== undefined) {
            setFields.pricePaise = details.pricePaise;
        }
        if (details.durationDays !== undefined) {
            setFields.durationDays = details.durationDays;
        }

        const updateDoc: Record<string, unknown> = {};
        if (Object.keys(setFields).length > 0) {
            updateDoc.$set = setFields;
        }
        if (Object.keys(unsetFields).length > 0) {
            updateDoc.$unset = unsetFields;
        }

        const doc = await UserSubscriptionPlanModel.findByIdAndUpdate(
            id,
            updateDoc,
            { returnDocument: "after", runValidators: true }
        );
        return doc ? mapPlanToDomain(doc) : null;
    }

    async updateStatus(
        id: string,
        isActive: boolean
    ): Promise<UserSubscriptionPlan | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const doc = await UserSubscriptionPlanModel.findByIdAndUpdate(
            id,
            { $set: { isActive } },
            { returnDocument: "after", runValidators: true }
        );
        return doc ? mapPlanToDomain(doc) : null;
    }

    async upsertDefaultPlanIfAbsent(
        plan: UserSubscriptionPlan
    ): Promise<boolean> {
        const result = await UserSubscriptionPlanModel.updateOne(
            { code: plan.code },
            {
                $setOnInsert: {
                    code: plan.code,
                    name: plan.name,
                    ...(plan.description !== undefined
                        ? { description: plan.description }
                        : {}),
                    pricePaise: plan.pricePaise,
                    currency: plan.currency,
                    durationDays: plan.durationDays,
                    isActive: plan.isActive,
                    createdBy: null,
                },
            },
            { upsert: true }
        );
        return (result.upsertedCount ?? 0) > 0;
    }
}

