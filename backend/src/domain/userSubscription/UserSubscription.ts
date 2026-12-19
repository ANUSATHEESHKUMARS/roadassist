import { DomainError } from "../errors/DomainError.js";
import type { UserSubscriptionCurrency } from "./UserSubscriptionPlan.js";

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface UserSubscriptionPlanSnapshot {
    planId: string;
    code: string;
    name: string;
    pricePaise: number;
    durationDays: number;
    currency: UserSubscriptionCurrency;
}

export type EffectiveUserSubscriptionStatus = "active" | "expired";

export interface UserSubscriptionProps {
    id?: string | undefined;
    userId: string;
    planId: string;
    planSnapshot: UserSubscriptionPlanSnapshot;
    latestPaymentId?: string | undefined;
    startsAt: Date;
    expiresAt: Date;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export function addUserSubscriptionDurationDays(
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

export function validateUserPlanSnapshot(
    snapshot: UserSubscriptionPlanSnapshot
): UserSubscriptionPlanSnapshot {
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
        code: snapshot.code.trim(),
        name: snapshot.name.trim(),
        pricePaise: snapshot.pricePaise,
        durationDays: snapshot.durationDays,
        currency: snapshot.currency,
    };
}

export class UserSubscription {
    private readonly props: UserSubscriptionProps;

    constructor(props: UserSubscriptionProps) {
        const userId = typeof props.userId === "string" ? props.userId.trim() : "";
        const planId = typeof props.planId === "string" ? props.planId.trim() : "";
        if (!userId || !planId) {
            throw new DomainError(
                "userId and planId are required for UserSubscription",
                "INVALID_USER_SUBSCRIPTION"
            );
        }

        if (
            !(props.startsAt instanceof Date) ||
            Number.isNaN(props.startsAt.getTime()) ||
            !(props.expiresAt instanceof Date) ||
            Number.isNaN(props.expiresAt.getTime())
        ) {
            throw new DomainError(
                "Valid startsAt and expiresAt timestamps are required",
                "INVALID_SUBSCRIPTION_DATE"
            );
        }

        if (props.expiresAt.getTime() <= props.startsAt.getTime()) {
            throw new DomainError(
                "Subscription expiresAt must be after startsAt",
                "INVALID_SUBSCRIPTION_DATE"
            );
        }

        this.props = {
            id: props.id,
            userId,
            planId,
            planSnapshot: validateUserPlanSnapshot(props.planSnapshot),
            latestPaymentId: props.latestPaymentId?.trim() || undefined,
            startsAt: props.startsAt,
            expiresAt: props.expiresAt,
            createdAt: props.createdAt,
            updatedAt: props.updatedAt,
        };
    }

    static createInitial(params: {
        userId: string;
        planSnapshot: UserSubscriptionPlanSnapshot;
        startsAt: Date;
        latestPaymentId: string;
    }): UserSubscription {
        const snapshot = validateUserPlanSnapshot(params.planSnapshot);
        const expiresAt = addUserSubscriptionDurationDays(
            params.startsAt,
            snapshot.durationDays
        );

        return new UserSubscription({
            userId: params.userId,
            planId: snapshot.planId,
            planSnapshot: snapshot,
            latestPaymentId: params.latestPaymentId,
            startsAt: params.startsAt,
            expiresAt,
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get userId(): string {
        return this.props.userId;
    }

    get planId(): string {
        return this.props.planId;
    }

    get planSnapshot(): UserSubscriptionPlanSnapshot {
        return this.props.planSnapshot;
    }

    get latestPaymentId(): string | undefined {
        return this.props.latestPaymentId;
    }

    get startsAt(): Date {
        return this.props.startsAt;
    }

    get expiresAt(): Date {
        return this.props.expiresAt;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    /**
     * Authoritative entitlement check:
     * active when startsAt <= now and now < expiresAt.
     */
    isActive(now: Date = new Date()): boolean {
        const nowMs = now.getTime();
        return (
            nowMs >= this.props.startsAt.getTime() &&
            nowMs < this.props.expiresAt.getTime()
        );
    }

    isExpired(now: Date = new Date()): boolean {
        return now.getTime() >= this.props.expiresAt.getTime();
    }

    getEffectiveStatus(now: Date = new Date()): EffectiveUserSubscriptionStatus {
        return this.isActive(now) ? "active" : "expired";
    }

    getRemainingDays(now: Date = new Date()): number {
        const diffMs = this.props.expiresAt.getTime() - now.getTime();
        if (diffMs <= 0) {
            return 0;
        }
        return Math.ceil(diffMs / MS_PER_DAY);
    }

    /**
     * Early renewal extends from current expiresAt;
     * expired renewal starts from activation timestamp `now`.
     */
    calculateRenewalWindow(
        now: Date,
        purchasedDurationDays: number
    ): { baseStartAt: Date; newExpiresAt: Date } {
        const baseMs = Math.max(now.getTime(), this.props.expiresAt.getTime());
        const baseStartAt = new Date(baseMs);
        const newExpiresAt = addUserSubscriptionDurationDays(
            baseStartAt,
            purchasedDurationDays
        );
        return { baseStartAt, newExpiresAt };
    }
}

