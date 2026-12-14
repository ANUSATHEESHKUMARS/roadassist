import { DomainError } from "../errors/DomainError.js";

export type SubscriptionPlanCurrency = "INR";

export const PLAN_CODE_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PLAN_CODE_MIN_LENGTH = 2;
export const PLAN_CODE_MAX_LENGTH = 50;
export const PLAN_NAME_MIN_LENGTH = 2;
export const PLAN_NAME_MAX_LENGTH = 100;
export const PLAN_DESCRIPTION_MAX_LENGTH = 500;
/**
 * Upper bound of 100 years (36,500 days) prevents Date overflow during future
 * subscription expiration arithmetic while comfortably supporting multi-year plans.
 */
export const PLAN_MAX_DURATION_DAYS = 36500;

export interface AdminSubscriptionPlanProps {
    id?: string;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: SubscriptionPlanCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: string | null;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface UpdateAdminSubscriptionPlanDetailsProps {
    name?: string;
    description?: string;
    clearDescription?: boolean;
    pricePaise?: number;
    durationDays?: number;
}

export function normalizePlanCode(rawCode: unknown): string {
    if (typeof rawCode !== "string") {
        throw new DomainError(
            "Subscription plan code must be a string",
            "INVALID_PLAN_CODE"
        );
    }

    const normalized = rawCode.trim().toLowerCase();
    if (
        normalized.length < PLAN_CODE_MIN_LENGTH ||
        normalized.length > PLAN_CODE_MAX_LENGTH ||
        !PLAN_CODE_REGEX.test(normalized)
    ) {
        throw new DomainError(
            `Plan code must be ${PLAN_CODE_MIN_LENGTH}-${PLAN_CODE_MAX_LENGTH} characters using lowercase letters, numbers, and single hyphens`,
            "INVALID_PLAN_CODE"
        );
    }

    return normalized;
}

export function normalizePlanName(rawName: unknown): string {
    if (typeof rawName !== "string") {
        throw new DomainError(
            "Subscription plan name must be a string",
            "INVALID_PLAN_NAME"
        );
    }

    const trimmed = rawName.trim();
    if (
        trimmed.length < PLAN_NAME_MIN_LENGTH ||
        trimmed.length > PLAN_NAME_MAX_LENGTH
    ) {
        throw new DomainError(
            `Plan name must be between ${PLAN_NAME_MIN_LENGTH} and ${PLAN_NAME_MAX_LENGTH} characters`,
            "INVALID_PLAN_NAME"
        );
    }

    return trimmed;
}

export function normalizePlanDescription(
    rawDescription: unknown
): string | undefined {
    if (rawDescription === undefined) {
        return undefined;
    }

    if (typeof rawDescription !== "string") {
        throw new DomainError(
            "Subscription plan description must be a string",
            "INVALID_PLAN_DESCRIPTION"
        );
    }

    const trimmed = rawDescription.trim();
    if (trimmed.length === 0) {
        return undefined;
    }

    if (trimmed.length > PLAN_DESCRIPTION_MAX_LENGTH) {
        throw new DomainError(
            `Plan description must not exceed ${PLAN_DESCRIPTION_MAX_LENGTH} characters`,
            "INVALID_PLAN_DESCRIPTION"
        );
    }

    return trimmed;
}

export function assertValidPricePaise(rawPrice: unknown): number {
    if (
        typeof rawPrice !== "number" ||
        !Number.isFinite(rawPrice) ||
        !Number.isSafeInteger(rawPrice) ||
        rawPrice <= 0
    ) {
        throw new DomainError(
            "Plan pricePaise must be a positive safe integer in paise",
            "INVALID_PLAN_PRICE"
        );
    }

    return rawPrice;
}

export function assertValidDurationDays(rawDuration: unknown): number {
    if (
        typeof rawDuration !== "number" ||
        !Number.isFinite(rawDuration) ||
        !Number.isSafeInteger(rawDuration) ||
        rawDuration <= 0 ||
        rawDuration > PLAN_MAX_DURATION_DAYS
    ) {
        throw new DomainError(
            `Plan durationDays must be a whole number between 1 and ${PLAN_MAX_DURATION_DAYS}`,
            "INVALID_PLAN_DURATION"
        );
    }

    return rawDuration;
}

export function assertValidPlanCurrency(
    rawCurrency: unknown
): SubscriptionPlanCurrency {
    if (rawCurrency !== "INR") {
        throw new DomainError(
            "Subscription plan currency must be INR",
            "INVALID_PLAN_CURRENCY"
        );
    }

    return "INR";
}

export function assertValidIsActive(rawIsActive: unknown): boolean {
    if (typeof rawIsActive !== "boolean") {
        throw new DomainError(
            "Subscription plan isActive must be a boolean",
            "INVALID_PLAN_STATUS"
        );
    }

    return rawIsActive;
}

export class AdminSubscriptionPlan {
    private readonly props: AdminSubscriptionPlanProps;

    constructor(props: AdminSubscriptionPlanProps) {
        const normalizedCode = normalizePlanCode(props.code);
        const normalizedName = normalizePlanName(props.name);
        const normalizedDescription = normalizePlanDescription(
            props.description
        );
        const validPricePaise = assertValidPricePaise(props.pricePaise);
        const validCurrency = assertValidPlanCurrency(props.currency);
        const validDurationDays = assertValidDurationDays(props.durationDays);
        const validIsActive = assertValidIsActive(props.isActive);

        if (props.createdBy !== null && typeof props.createdBy !== "string") {
            throw new DomainError(
                "Subscription plan createdBy must be a string ID or null",
                "INVALID_PLAN_CREATOR"
            );
        }

        const normalizedCreatedBy =
            typeof props.createdBy === "string"
                ? props.createdBy.trim()
                : null;
        if (props.createdBy !== null && !normalizedCreatedBy) {
            throw new DomainError(
                "Subscription plan createdBy cannot be an empty string",
                "INVALID_PLAN_CREATOR"
            );
        }

        this.props = {
            ...(props.id !== undefined ? { id: props.id } : {}),
            code: normalizedCode,
            name: normalizedName,
            ...(normalizedDescription !== undefined
                ? { description: normalizedDescription }
                : {}),
            pricePaise: validPricePaise,
            currency: validCurrency,
            durationDays: validDurationDays,
            isActive: validIsActive,
            createdBy: normalizedCreatedBy,
            ...(props.createdAt !== undefined
                ? { createdAt: props.createdAt }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: props.updatedAt }
                : {}),
        };
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get code(): string {
        return this.props.code;
    }

    get name(): string {
        return this.props.name;
    }

    get description(): string | undefined {
        return this.props.description;
    }

    get pricePaise(): number {
        return this.props.pricePaise;
    }

    get currency(): SubscriptionPlanCurrency {
        return this.props.currency;
    }

    get durationDays(): number {
        return this.props.durationDays;
    }

    get isActive(): boolean {
        return this.props.isActive;
    }

    get createdBy(): string | null {
        return this.props.createdBy;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    updateDetails(
        changes: UpdateAdminSubscriptionPlanDetailsProps
    ): AdminSubscriptionPlan {
        const hasAnyField =
            changes.name !== undefined ||
            changes.description !== undefined ||
            changes.clearDescription === true ||
            changes.pricePaise !== undefined ||
            changes.durationDays !== undefined;

        if (!hasAnyField) {
            throw new DomainError(
                "At least one updatable plan field is required",
                "EMPTY_PLAN_UPDATE"
            );
        }

        const nextDescription =
            changes.clearDescription === true
                ? undefined
                : changes.description !== undefined
                  ? normalizePlanDescription(changes.description)
                  : this.props.description;

        return new AdminSubscriptionPlan({
            ...(this.props.id !== undefined ? { id: this.props.id } : {}),
            code: this.props.code,
            name:
                changes.name !== undefined
                    ? normalizePlanName(changes.name)
                    : this.props.name,
            ...(nextDescription !== undefined
                ? { description: nextDescription }
                : {}),
            pricePaise:
                changes.pricePaise !== undefined
                    ? assertValidPricePaise(changes.pricePaise)
                    : this.props.pricePaise,
            currency: this.props.currency,
            durationDays:
                changes.durationDays !== undefined
                    ? assertValidDurationDays(changes.durationDays)
                    : this.props.durationDays,
            isActive: this.props.isActive,
            createdBy: this.props.createdBy,
            ...(this.props.createdAt !== undefined
                ? { createdAt: this.props.createdAt }
                : {}),
            ...(this.props.updatedAt !== undefined
                ? { updatedAt: this.props.updatedAt }
                : {}),
        });
    }

    activate(): AdminSubscriptionPlan {
        return this.setActiveStatus(true);
    }

    deactivate(): AdminSubscriptionPlan {
        return this.setActiveStatus(false);
    }

    setActiveStatus(isActive: boolean): AdminSubscriptionPlan {
        const validStatus = assertValidIsActive(isActive);

        return new AdminSubscriptionPlan({
            ...(this.props.id !== undefined ? { id: this.props.id } : {}),
            code: this.props.code,
            name: this.props.name,
            ...(this.props.description !== undefined
                ? { description: this.props.description }
                : {}),
            pricePaise: this.props.pricePaise,
            currency: this.props.currency,
            durationDays: this.props.durationDays,
            isActive: validStatus,
            createdBy: this.props.createdBy,
            ...(this.props.createdAt !== undefined
                ? { createdAt: this.props.createdAt }
                : {}),
            ...(this.props.updatedAt !== undefined
                ? { updatedAt: this.props.updatedAt }
                : {}),
        });
    }
}

