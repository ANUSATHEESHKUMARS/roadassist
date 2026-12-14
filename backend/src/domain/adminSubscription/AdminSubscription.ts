import { DomainError } from "../errors/DomainError.ts";
import type { SubscriptionPlanCurrency } from "./AdminSubscriptionPlan.ts";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface AdminSubscriptionPlanSnapshot {
    planId: string;
    code: string;
    name: string;
    pricePaise: number;
    durationDays: number;
    currency: SubscriptionPlanCurrency;
}

export interface AdminSubscriptionProps {
    id?: string;
    userId: string;
    applicationId: string;
    planId: string;
    planSnapshot: AdminSubscriptionPlanSnapshot;
    startsAt: Date;
    expiresAt: Date;
    latestPaymentId?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export type EffectiveAdminSubscriptionStatus = "active" | "expired";

export function addSubscriptionDurationDays(
    startDate: Date,
    durationDays: number
): Date {
    if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) {
        throw new DomainError(
            "Valid subscription start date is required",
            "INVALID_SUBSCRIPTION_DATE"
        );
    }
    if (
        typeof durationDays !== "number" ||
        !Number.isSafeInteger(durationDays) ||
        durationDays <= 0
    ) {
        throw new DomainError(
            "Subscription durationDays must be a positive integer",
            "INVALID_SUBSCRIPTION_DURATION"
        );
    }

    return new Date(startDate.getTime() + durationDays * MS_PER_DAY);
}

export function validatePlanSnapshot(
    snapshot: AdminSubscriptionPlanSnapshot
): AdminSubscriptionPlanSnapshot {
    if (!snapshot.planId?.trim()) {
        throw new DomainError(
            "Plan snapshot planId is required",
            "INVALID_PLAN_SNAPSHOT"
        );
    }
    if (!snapshot.code?.trim()) {
        throw new DomainError(
            "Plan snapshot code is required",
            "INVALID_PLAN_SNAPSHOT"
        );
    }
    if (!snapshot.name?.trim()) {
        throw new DomainError(
            "Plan snapshot name is required",
            "INVALID_PLAN_SNAPSHOT"
        );
    }
    if (
        !Number.isSafeInteger(snapshot.pricePaise) ||
        snapshot.pricePaise <= 0
    ) {
        throw new DomainError(
            "Plan snapshot pricePaise must be a positive integer",
            "INVALID_PLAN_SNAPSHOT"
        );
    }
    if (
        !Number.isSafeInteger(snapshot.durationDays) ||
        snapshot.durationDays <= 0
    ) {
        throw new DomainError(
            "Plan snapshot durationDays must be a positive integer",
            "INVALID_PLAN_SNAPSHOT"
        );
    }
    if (snapshot.currency !== "INR") {
        throw new DomainError(
            "Plan snapshot currency must be INR",
            "INVALID_PLAN_SNAPSHOT"
        );
    }

    return {
        planId: snapshot.planId.trim(),
        code: snapshot.code.trim().toLowerCase(),
        name: snapshot.name.trim(),
        pricePaise: snapshot.pricePaise,
        durationDays: snapshot.durationDays,
        currency: snapshot.currency,
    };
}

export class AdminSubscription {
    private readonly props: AdminSubscriptionProps;

    constructor(props: AdminSubscriptionProps) {
        const userId = typeof props.userId === "string" ? props.userId.trim() : "";
        const applicationId =
            typeof props.applicationId === "string"
                ? props.applicationId.trim()
                : "";
        const planId = typeof props.planId === "string" ? props.planId.trim() : "";

        if (!userId) {
            throw new DomainError(
                "Subscription owner userId is required",
                "INVALID_ADMIN_SUBSCRIPTION"
            );
        }
        if (!applicationId) {
            throw new DomainError(
                "Originating approved applicationId is required",
                "INVALID_ADMIN_SUBSCRIPTION"
            );
        }
        if (!planId) {
            throw new DomainError(
                "Subscription planId is required",
                "INVALID_ADMIN_SUBSCRIPTION"
            );
        }
        if (
            !(props.startsAt instanceof Date) ||
            Number.isNaN(props.startsAt.getTime())
        ) {
            throw new DomainError(
                "Valid subscription startsAt is required",
                "INVALID_SUBSCRIPTION_DATE"
            );
        }
        if (
            !(props.expiresAt instanceof Date) ||
            Number.isNaN(props.expiresAt.getTime())
        ) {
            throw new DomainError(
                "Valid subscription expiresAt is required",
                "INVALID_SUBSCRIPTION_DATE"
            );
        }
        if (props.expiresAt.getTime() <= props.startsAt.getTime()) {
            throw new DomainError(
                "Subscription expiresAt must be after startsAt",
                "INVALID_SUBSCRIPTION_DATE"
            );
        }

        const sanitizedSnapshot = validatePlanSnapshot(props.planSnapshot);

        this.props = {
            ...(props.id !== undefined ? { id: props.id } : {}),
            userId,
            applicationId,
            planId,
            planSnapshot: sanitizedSnapshot,
            startsAt: new Date(props.startsAt.getTime()),
            expiresAt: new Date(props.expiresAt.getTime()),
            ...(props.latestPaymentId !== undefined
                ? { latestPaymentId: props.latestPaymentId.trim() }
                : {}),
            ...(props.createdAt !== undefined
                ? { createdAt: props.createdAt }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: props.updatedAt }
                : {}),
        };
    }

    static createInitial(params: {
        userId: string;
        applicationId: string;
        planSnapshot: AdminSubscriptionPlanSnapshot;
        startsAt: Date;
        latestPaymentId?: string;
    }): AdminSubscription {
        const snapshot = validatePlanSnapshot(params.planSnapshot);
        const expiresAt = addSubscriptionDurationDays(
            params.startsAt,
            snapshot.durationDays
        );

        return new AdminSubscription({
            userId: params.userId,
            applicationId: params.applicationId,
            planId: snapshot.planId,
            planSnapshot: snapshot,
            startsAt: params.startsAt,
            expiresAt,
            ...(params.latestPaymentId !== undefined
                ? { latestPaymentId: params.latestPaymentId }
                : {}),
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get userId(): string {
        return this.props.userId;
    }

    get applicationId(): string {
        return this.props.applicationId;
    }

    get planId(): string {
        return this.props.planId;
    }

    get planSnapshot(): AdminSubscriptionPlanSnapshot {
        return { ...this.props.planSnapshot };
    }

    get startsAt(): Date {
        return new Date(this.props.startsAt.getTime());
    }

    get expiresAt(): Date {
        return new Date(this.props.expiresAt.getTime());
    }

    get latestPaymentId(): string | undefined {
        return this.props.latestPaymentId;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    isExpired(now: Date): boolean {
        return now.getTime() >= this.props.expiresAt.getTime();
    }

    isActive(now: Date): boolean {
        return !this.isExpired(now);
    }

    getEffectiveStatus(now: Date): EffectiveAdminSubscriptionStatus {
        return this.isExpired(now) ? "expired" : "active";
    }

    getRemainingDays(now: Date): number {
        const diffMs = this.props.expiresAt.getTime() - now.getTime();
        if (diffMs <= 0) {
            return 0;
        }
        return Math.ceil(diffMs / MS_PER_DAY);
    }

    calculateRenewalWindow(
        now: Date,
        purchasedDurationDays: number
    ): { baseTime: Date; newExpiresAt: Date } {
        const baseMs = Math.max(now.getTime(), this.props.expiresAt.getTime());
        const baseTime = new Date(baseMs);
        return {
            baseTime,
            newExpiresAt: addSubscriptionDurationDays(
                baseTime,
                purchasedDurationDays
            ),
        };
    }
}

