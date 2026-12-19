import { DomainError } from "../errors/DomainError.js";

export type UserSubscriptionCurrency = "INR";

export const USER_PLAN_CODE_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const USER_PLAN_CODE_MIN_LENGTH = 2;
export const USER_PLAN_CODE_MAX_LENGTH = 50;
export const USER_PLAN_NAME_MIN_LENGTH = 2;
export const USER_PLAN_NAME_MAX_LENGTH = 100;
export const USER_PLAN_DESCRIPTION_MAX_LENGTH = 500;
export const USER_PLAN_MAX_DURATION_DAYS = 36500;

export interface UserSubscriptionPlanProps {
    id?: string | undefined;
    code: string;
    name: string;
    description?: string | undefined;
    pricePaise: number;
    currency: UserSubscriptionCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: string | null;
    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export interface UpdateUserSubscriptionPlanDetailsProps {
    name?: string | undefined;
    description?: string | undefined;
    clearDescription?: boolean | undefined;
    pricePaise?: number | undefined;
    durationDays?: number | undefined;
}

export function normalizeUserPlanCode(rawCode: unknown): string {
    if (typeof rawCode !== "string") {
        throw new DomainError(
            "Subscription plan code must be a string",
            "INVALID_PLAN_CODE"
        );
    }

    const normalized = rawCode.trim().toLowerCase();
    if (
        normalized.length < USER_PLAN_CODE_MIN_LENGTH ||
        normalized.length > USER_PLAN_CODE_MAX_LENGTH ||
        !USER_PLAN_CODE_REGEX.test(normalized)
    ) {
        throw new DomainError(
            `Plan code must be ${USER_PLAN_CODE_MIN_LENGTH}-${USER_PLAN_CODE_MAX_LENGTH} characters using lowercase letters, numbers, and single hyphens`,
            "INVALID_PLAN_CODE"
        );
    }

    return normalized;
}

export function normalizeUserPlanName(rawName: unknown): string {
    if (typeof rawName !== "string") {
        throw new DomainError(
            "Subscription plan name must be a string",
            "INVALID_PLAN_NAME"
        );
    }

    const trimmed = rawName.trim();
    if (
        trimmed.length < USER_PLAN_NAME_MIN_LENGTH ||
        trimmed.length > USER_PLAN_NAME_MAX_LENGTH
    ) {
        throw new DomainError(
            `Plan name must be between ${USER_PLAN_NAME_MIN_LENGTH} and ${USER_PLAN_NAME_MAX_LENGTH} characters`,
            "INVALID_PLAN_NAME"
        );
    }

    return trimmed;
}

export function normalizeUserPlanDescription(
    rawDescription: unknown
): string | undefined {
    if (rawDescription === undefined || rawDescription === null) {
        return undefined;
    }
    if (typeof rawDescription !== "string") {
        throw new DomainError(
            "Subscription plan description must be a string",
            "INVALID_PLAN_DESCRIPTION"
        );
    }

    const trimmed = rawDescription.trim();
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.length > USER_PLAN_DESCRIPTION_MAX_LENGTH) {
        throw new DomainError(
            `Plan description cannot exceed ${USER_PLAN_DESCRIPTION_MAX_LENGTH} characters`,
            "INVALID_PLAN_DESCRIPTION"
        );
    }

    return trimmed;
}

export function validateUserPlanPricePaise(rawPricePaise: unknown): number {
    if (
        typeof rawPricePaise !== "number" ||
        !Number.isSafeInteger(rawPricePaise) ||
        rawPricePaise <= 0
    ) {
        throw new DomainError(
            "Plan pricePaise must be a positive integer",
            "INVALID_PLAN_PRICE"
        );
    }
    return rawPricePaise;
}

export function validateUserPlanDurationDays(rawDurationDays: unknown): number {
    if (
        typeof rawDurationDays !== "number" ||
        !Number.isSafeInteger(rawDurationDays) ||
        rawDurationDays <= 0 ||
        rawDurationDays > USER_PLAN_MAX_DURATION_DAYS
    ) {
        throw new DomainError(
            `Plan durationDays must be an integer between 1 and ${USER_PLAN_MAX_DURATION_DAYS}`,
            "INVALID_PLAN_DURATION"
        );
    }
    return rawDurationDays;
}

export function validateUserPlanCurrency(
    rawCurrency: unknown
): UserSubscriptionCurrency {
    if (rawCurrency === undefined) {
        return "INR";
    }
    if (typeof rawCurrency !== "string" || rawCurrency.trim().toUpperCase() !== "INR") {
        throw new DomainError(
            "Only INR currency is supported for User Subscription plans",
            "UNSUPPORTED_PLAN_CURRENCY"
        );
    }
    return "INR";
}

export class UserSubscriptionPlan {
    private props: UserSubscriptionPlanProps;

    constructor(props: UserSubscriptionPlanProps) {
        const code = normalizeUserPlanCode(props.code);
        const name = normalizeUserPlanName(props.name);
        const description = normalizeUserPlanDescription(props.description);
        const pricePaise = validateUserPlanPricePaise(props.pricePaise);
        const currency = validateUserPlanCurrency(props.currency);
        const durationDays = validateUserPlanDurationDays(props.durationDays);

        if (typeof props.isActive !== "boolean") {
            throw new DomainError(
                "Plan isActive must be a boolean",
                "INVALID_PLAN_STATUS"
            );
        }

        const createdBy =
            props.createdBy === null
                ? null
                : typeof props.createdBy === "string" && props.createdBy.trim()
                  ? props.createdBy.trim()
                  : null;

        this.props = {
            id: props.id,
            code,
            name,
            description,
            pricePaise,
            currency,
            durationDays,
            isActive: props.isActive,
            createdBy,
            createdAt: props.createdAt,
            updatedAt: props.updatedAt,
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

    get currency(): UserSubscriptionCurrency {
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

    updateDetails(changes: UpdateUserSubscriptionPlanDetailsProps): void {
        if (changes.name !== undefined) {
            this.props.name = normalizeUserPlanName(changes.name);
        }
        if (changes.clearDescription) {
            this.props.description = undefined;
        } else if (changes.description !== undefined) {
            this.props.description = normalizeUserPlanDescription(
                changes.description
            );
        }
        if (changes.pricePaise !== undefined) {
            this.props.pricePaise = validateUserPlanPricePaise(
                changes.pricePaise
            );
        }
        if (changes.durationDays !== undefined) {
            this.props.durationDays = validateUserPlanDurationDays(
                changes.durationDays
            );
        }
    }

    setActiveStatus(isActive: boolean): void {
        this.props.isActive = isActive;
    }
}

