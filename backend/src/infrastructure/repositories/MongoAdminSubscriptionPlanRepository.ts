import { Types } from "mongoose";
import {
    AdminSubscriptionPlanMapper,
    type AdminSubscriptionPlanPersistenceRecord,
} from "../../application/mappers/AdminSubscriptionPlanMapper.js";
import { buildPlanConflictError } from "../../application/validators/AdminSubscriptionPlanValidator.js";
import { AdminSubscriptionPlan } from "../../domain/adminSubscription/AdminSubscriptionPlan.js";
import type {
    AdminSubscriptionPlanDetailsUpdate,
    DefaultPlanUpsertResult,
    IAdminSubscriptionPlanRepository,
} from "../../domain/repositories/IAdminSubscriptionPlanRepository.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import { AdminSubscriptionPlanModel } from "../databases/models/AdminSubscriptionPlanModel.js";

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

function isMongooseValidationError(error: unknown): error is Error {
    return (
        typeof error === "object" &&
        error !== null &&
        "name" in error &&
        (error as { name?: unknown }).name === "ValidationError"
    );
}

export class MongoAdminSubscriptionPlanRepository
    implements IAdminSubscriptionPlanRepository
{
    async create(
        plan: AdminSubscriptionPlan
    ): Promise<AdminSubscriptionPlan> {
        try {
            const created = await AdminSubscriptionPlanModel.create({
                code: plan.code,
                name: plan.name,
                ...(plan.description !== undefined
                    ? { description: plan.description }
                    : {}),
                pricePaise: plan.pricePaise,
                currency: plan.currency,
                durationDays: plan.durationDays,
                isActive: plan.isActive,
                createdBy: plan.createdBy
                    ? new Types.ObjectId(plan.createdBy)
                    : null,
            });

            return AdminSubscriptionPlanMapper.toEntity(
                created as AdminSubscriptionPlanPersistenceRecord
            );
        } catch (error: unknown) {
            if (isMongoDuplicateKeyError(error)) {
                throw buildPlanConflictError(
                    `Subscription plan code '${plan.code}' already exists`
                );
            }
            if (isMongooseValidationError(error)) {
                throw new BadRequest(
                    "Invalid subscription plan data",
                    "PLAN_VALIDATION_ERROR"
                );
            }
            throw error;
        }
    }

    async findById(id: string): Promise<AdminSubscriptionPlan | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const doc = await AdminSubscriptionPlanModel.findById(id).lean().exec();
        if (!doc) {
            return null;
        }

        return AdminSubscriptionPlanMapper.toEntity(
            doc as AdminSubscriptionPlanPersistenceRecord
        );
    }

    async findByCode(code: string): Promise<AdminSubscriptionPlan | null> {
        const normalizedCode = code.trim().toLowerCase();
        if (!normalizedCode) {
            return null;
        }

        const doc = await AdminSubscriptionPlanModel.findOne({
            code: normalizedCode,
        })
            .lean()
            .exec();
        if (!doc) {
            return null;
        }

        return AdminSubscriptionPlanMapper.toEntity(
            doc as AdminSubscriptionPlanPersistenceRecord
        );
    }

    async findAll(): Promise<AdminSubscriptionPlan[]> {
        const docs = await AdminSubscriptionPlanModel.find({})
            .sort({ durationDays: 1, createdAt: 1, code: 1 })
            .lean()
            .exec();

        return docs.map((doc) =>
            AdminSubscriptionPlanMapper.toEntity(
                doc as AdminSubscriptionPlanPersistenceRecord
            )
        );
    }

    async findActive(): Promise<AdminSubscriptionPlan[]> {
        const docs = await AdminSubscriptionPlanModel.find({ isActive: true })
            .sort({ durationDays: 1, createdAt: 1, code: 1 })
            .lean()
            .exec();

        return docs.map((doc) =>
            AdminSubscriptionPlanMapper.toEntity(
                doc as AdminSubscriptionPlanPersistenceRecord
            )
        );
    }

    async updateDetails(
        id: string,
        details: AdminSubscriptionPlanDetailsUpdate
    ): Promise<AdminSubscriptionPlan | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const setFields: Record<string, unknown> = {};
        const unsetFields: Record<string, 1> = {};

        if (details.name !== undefined) {
            setFields.name = details.name;
        }
        if (details.clearDescription === true) {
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

        const updateQuery: Record<string, unknown> = {};
        if (Object.keys(setFields).length > 0) {
            updateQuery.$set = setFields;
        }
        if (Object.keys(unsetFields).length > 0) {
            updateQuery.$unset = unsetFields;
        }

        try {
            const updatedDoc = await AdminSubscriptionPlanModel.findByIdAndUpdate(
                id,
                updateQuery,
                {
                    new: true,
                    runValidators: true,
                }
            )
                .lean()
                .exec();

            if (!updatedDoc) {
                return null;
            }

            return AdminSubscriptionPlanMapper.toEntity(
                updatedDoc as AdminSubscriptionPlanPersistenceRecord
            );
        } catch (error: unknown) {
            if (isMongooseValidationError(error)) {
                throw new BadRequest(
                    "Invalid subscription plan update data",
                    "PLAN_VALIDATION_ERROR"
                );
            }
            throw error;
        }
    }

    async updateStatus(
        id: string,
        isActive: boolean
    ): Promise<AdminSubscriptionPlan | null> {
        if (!Types.ObjectId.isValid(id)) {
            return null;
        }

        const updatedDoc = await AdminSubscriptionPlanModel.findByIdAndUpdate(
            id,
            { $set: { isActive } },
            {
                new: true,
                runValidators: true,
            }
        )
            .lean()
            .exec();

        if (!updatedDoc) {
            return null;
        }

        return AdminSubscriptionPlanMapper.toEntity(
            updatedDoc as AdminSubscriptionPlanPersistenceRecord
        );
    }

    async upsertDefaultPlanIfAbsent(
        plan: AdminSubscriptionPlan
    ): Promise<DefaultPlanUpsertResult> {
        let created: boolean;
        try {
            const updateResult = await AdminSubscriptionPlanModel.updateOne(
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
                {
                    upsert: true,
                    runValidators: true,
                    setDefaultsOnInsert: true,
                }
            ).exec();

            created =
                updateResult.upsertedCount > 0 ||
                updateResult.upsertedId !== null;
        } catch (error: unknown) {
            if (!isMongoDuplicateKeyError(error)) {
                throw error;
            }
            created = false;
        }

        const storedDoc = await AdminSubscriptionPlanModel.findOne({
            code: plan.code,
        })
            .lean()
            .exec();
        if (!storedDoc) {
            throw new Error(
                `Failed to load default subscription plan '${plan.code}' after upsert`
            );
        }

        return {
            created,
            plan: AdminSubscriptionPlanMapper.toEntity(
                storedDoc as AdminSubscriptionPlanPersistenceRecord
            ),
        };
    }
}
