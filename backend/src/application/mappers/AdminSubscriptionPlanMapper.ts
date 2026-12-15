import {
    AdminSubscriptionPlan,
    type SubscriptionPlanCurrency,
} from "../../domain/adminSubscription/AdminSubscriptionPlan.js";
import type {
    AdminSubscriptionPlanResponseDTO,
    PublicAdminSubscriptionPlanDTO,
} from "../dtos/adminSubscription/AdminSubscriptionPlanDtos.js";

export interface AdminSubscriptionPlanPersistenceRecord {
    _id: { toString(): string };
    code: string;
    name: string;
    description?: string | null;
    pricePaise: number;
    currency: SubscriptionPlanCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy?: { toString(): string } | string | null;
    createdAt?: Date;
    updatedAt?: Date;
}

export class AdminSubscriptionPlanMapper {
    static toEntity(
        record: AdminSubscriptionPlanPersistenceRecord
    ): AdminSubscriptionPlan {
        const createdBy =
            record.createdBy === null || record.createdBy === undefined
                ? null
                : typeof record.createdBy === "string"
                  ? record.createdBy
                  : record.createdBy.toString();

        return new AdminSubscriptionPlan({
            id: record._id.toString(),
            code: record.code,
            name: record.name,
            ...(record.description != null
                ? { description: record.description }
                : {}),
            pricePaise: record.pricePaise,
            currency: record.currency,
            durationDays: record.durationDays,
            isActive: record.isActive,
            createdBy,
            ...(record.createdAt !== undefined
                ? { createdAt: record.createdAt }
                : {}),
            ...(record.updatedAt !== undefined
                ? { updatedAt: record.updatedAt }
                : {}),
        });
    }

    static toResponseDto(
        plan: AdminSubscriptionPlan
    ): AdminSubscriptionPlanResponseDTO {
        if (!plan.id || !plan.createdAt || !plan.updatedAt) {
            throw new Error(
                "Persisted subscription plan must include id, createdAt, and updatedAt"
            );
        }

        return {
            id: plan.id,
            code: plan.code,
            name: plan.name,
            ...(plan.description !== undefined
                ? { description: plan.description }
                : {}),
            pricePaise: plan.pricePaise,
            currency: plan.currency,
            durationDays: plan.durationDays,
            isActive: plan.isActive,
            createdBy: plan.createdBy,
            createdAt: plan.createdAt,
            updatedAt: plan.updatedAt,
        };
    }

    static toPublicDto(
        plan: AdminSubscriptionPlan
    ): PublicAdminSubscriptionPlanDTO {
        if (!plan.id) {
            throw new Error("Persisted subscription plan must include id");
        }

        return {
            id: plan.id,
            code: plan.code,
            name: plan.name,
            ...(plan.description !== undefined
                ? { description: plan.description }
                : {}),
            pricePaise: plan.pricePaise,
            currency: plan.currency,
            durationDays: plan.durationDays,
        };
    }

    static sortDeterministic(
        plans: readonly AdminSubscriptionPlan[]
    ): AdminSubscriptionPlan[] {
        return [...plans].sort((a, b) => {
            if (a.durationDays !== b.durationDays) {
                return a.durationDays - b.durationDays;
            }
            const aTime = a.createdAt ? a.createdAt.getTime() : 0;
            const bTime = b.createdAt ? b.createdAt.getTime() : 0;
            if (aTime !== bTime) {
                return aTime - bTime;
            }
            return a.code.localeCompare(b.code);
        });
    }
}

