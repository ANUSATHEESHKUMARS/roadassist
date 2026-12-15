import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import type { AdminSubscription } from "../../domain/adminSubscription/AdminSubscription.ts";
import type { IAdminSubscriptionRepository } from "../../domain/repositories/IAdminSubscriptionRepository.ts";
import type { IUserRepository } from "../../domain/repositories/IUserRepository.js";
import type { User } from "../../domain/User/entities/User.js";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.js";
import type {
    AdminEntitlementEvaluation,
    IAdminSubscriptionEntitlementService,
} from "../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";

export interface InitialSubscriptionEligibilityResult {
    eligible: boolean;
    application?: AdminApplication;
    reasonCode?: string;
    reason?: string;
}

export interface RenewalSubscriptionEligibilityResult {
    eligible: boolean;
    reasonCode?: string;
    reason?: string;
}

export class AdminSubscriptionEntitlementService
    implements IAdminSubscriptionEntitlementService
{
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly subscriptionRepository: IAdminSubscriptionRepository,
        private readonly clock: () => Date = () => new Date()
    ) {}

    evaluateWithResolvedSubscription(
        user: User,
        subscription: AdminSubscription | null,
        now: Date = this.clock()
    ): AdminEntitlementEvaluation {
        if (user.status !== "active") {
            return {
                entitled: false,
                isGrandfatheredAdmin: Boolean(user.isGrandfatheredAdmin),
                adminSuspended: Boolean(user.adminSuspended),
                subscription: null,
                reasonCode: "ACCOUNT_BLOCKED",
                reason: "Your account is blocked",
            };
        }

        if (user.adminSuspended) {
            return {
                entitled: false,
                isGrandfatheredAdmin: Boolean(user.isGrandfatheredAdmin),
                adminSuspended: true,
                subscription: null,
                reasonCode: "ADMIN_ACCESS_SUSPENDED",
                reason: "Your Admin portal access has been suspended",
            };
        }

        if (!user.roles.includes("admin")) {
            return {
                entitled: false,
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                subscription: null,
                reasonCode: "ADMIN_ROLE_REQUIRED",
                reason: "Admin role is not assigned to this account",
            };
        }

        if (user.isGrandfatheredAdmin) {
            return {
                entitled: true,
                isGrandfatheredAdmin: true,
                adminSuspended: false,
                subscription: null,
            };
        }

        if (subscription && subscription.isActive(now)) {
            return {
                entitled: true,
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                subscription,
            };
        }

        if (subscription) {
            return {
                entitled: false,
                isGrandfatheredAdmin: false,
                adminSuspended: false,
                subscription,
                reasonCode: "ADMIN_SUBSCRIPTION_EXPIRED",
                reason: "Your Admin subscription has expired. Please renew before accessing Admin features or switch back to User mode.",
            };
        }

        return {
            entitled: false,
            isGrandfatheredAdmin: false,
            adminSuspended: false,
            subscription: null,
            reasonCode: "ADMIN_SUBSCRIPTION_REQUIRED",
            reason: "An active paid Admin subscription is required to access Admin features.",
        };
    }

    async evaluateEntitlement(
        user: User,
        now: Date = this.clock()
    ): Promise<AdminEntitlementEvaluation> {
        if (
            user.status !== "active" ||
            user.adminSuspended ||
            !user.roles.includes("admin") ||
            user.isGrandfatheredAdmin
        ) {
            return this.evaluateWithResolvedSubscription(user, null, now);
        }

        const userId = user.userId ?? "";
        const subscription = userId
            ? await this.subscriptionRepository.findByUserId(userId)
            : null;

        return this.evaluateWithResolvedSubscription(user, subscription, now);
    }

    async assertAdminEntitlement(
        userId: string,
        now: Date = this.clock()
    ): Promise<AdminEntitlementEvaluation> {
        const user = await this.userRepository.findById(userId);
        if (!user) {
            throw new ForbiddenError(
                "User account not found",
                "USER_NOT_FOUND"
            );
        }

        const evaluation = await this.evaluateEntitlement(user, now);
        if (!evaluation.entitled) {
            throw new ForbiddenError(
                evaluation.reason ?? "Admin subscription entitlement required",
                evaluation.reasonCode ?? "ADMIN_SUBSCRIPTION_REQUIRED"
            );
        }

        return evaluation;
    }

    evaluateInitialPurchaseEligibility(params: {
        user: User;
        existingSubscriptionExists: boolean;
        latestApplication: AdminApplication | null;
        identityDocument: AdminIdentityDocument | null;
        now: Date;
    }): InitialSubscriptionEligibilityResult {
        const {
            user,
            existingSubscriptionExists,
            latestApplication,
            identityDocument,
            now,
        } = params;

        if (user.status !== "active") {
            return {
                eligible: false,
                reasonCode: "ACCOUNT_BLOCKED",
                reason: "Blocked accounts cannot purchase an Admin subscription.",
            };
        }

        if (user.adminSuspended) {
            return {
                eligible: false,
                reasonCode: "ADMIN_ACCESS_SUSPENDED",
                reason: "Suspended Admin accounts cannot purchase an Admin subscription.",
            };
        }

        if (user.isGrandfatheredAdmin) {
            return {
                eligible: false,
                reasonCode: "GRANDFATHERED_ADMIN_EXEMPT",
                reason: "Existing grandfathered Admins already have perpetual Admin access.",
            };
        }

        if (existingSubscriptionExists) {
            return {
                eligible: false,
                reasonCode: "ADMIN_SUBSCRIPTION_ALREADY_EXISTS",
                reason: "An initial Admin subscription has already been activated for this account.",
            };
        }

        if (user.roles.includes("admin") || user.roles.includes("superadmin")) {
            return {
                eligible: false,
                reasonCode: "ROLE_NOT_ELIGIBLE_FOR_INITIAL_SUBSCRIPTION",
                reason: "Accounts that already hold Admin or Super Admin roles cannot purchase an initial applicant subscription.",
            };
        }

        if (user.activeRole !== "user") {
            return {
                eligible: false,
                reasonCode: "INVALID_ACTIVE_ROLE",
                reason: "Switch to your normal User role to purchase your Admin subscription.",
            };
        }

        if (!latestApplication || !latestApplication.id) {
            return {
                eligible: false,
                reasonCode: "ADMIN_APPLICATION_NOT_FOUND",
                reason: "Submit and get Super Admin approval for an Admin application first.",
            };
        }

        if (latestApplication.userId !== user.userId) {
            return {
                eligible: false,
                reasonCode: "ADMIN_APPLICATION_FORBIDDEN",
                reason: "Application ownership mismatch.",
            };
        }

        const effectiveStatus = latestApplication.getEffectiveStatus(now);
        if (effectiveStatus !== "approved") {
            return {
                eligible: false,
                reasonCode:
                    effectiveStatus === "expired"
                        ? "ADMIN_APPLICATION_APPROVAL_EXPIRED"
                        : "ADMIN_APPLICATION_NOT_APPROVED",
                reason:
                    effectiveStatus === "expired"
                        ? "Your 30-day application approval window has expired. Submit a new application."
                        : `Application status is '${effectiveStatus}'. Only approved applications can proceed to subscription checkout.`,
            };
        }

        if (
            !identityDocument ||
            !identityDocument.id ||
            identityDocument.uploadStatus !== "attached" ||
            identityDocument.attachedApplicationId !== latestApplication.id ||
            identityDocument.userId !== user.userId
        ) {
            return {
                eligible: false,
                reasonCode: "INVALID_IDENTITY_DOCUMENT",
                reason: "Attached identity document record is missing or mismatched.",
            };
        }

        if (identityDocument.scanStatus === "infected") {
            return {
                eligible: false,
                reasonCode: "IDENTITY_DOCUMENT_INFECTED",
                reason: "Identity document failed malware screening.",
            };
        }

        if (!identityDocument.isIdentityVerified()) {
            return {
                eligible: false,
                reasonCode: "IDENTITY_VERIFICATION_INCOMPLETE",
                reason: "Manual Super Admin identity verification must be completed before purchasing an Admin subscription.",
            };
        }

        return {
            eligible: true,
            application: latestApplication,
        };
    }

    evaluateRenewalEligibility(params: {
        user: User;
        subscription: AdminSubscription | null;
    }): RenewalSubscriptionEligibilityResult {
        const { user, subscription } = params;

        if (user.status !== "active") {
            return {
                eligible: false,
                reasonCode: "ACCOUNT_BLOCKED",
                reason: "Blocked accounts cannot renew an Admin subscription.",
            };
        }

        if (user.adminSuspended) {
            return {
                eligible: false,
                reasonCode: "ADMIN_ACCESS_SUSPENDED",
                reason: "Suspended Admin accounts cannot renew until Super Admin lifts suspension.",
            };
        }

        if (user.isGrandfatheredAdmin) {
            return {
                eligible: false,
                reasonCode: "GRANDFATHERED_ADMIN_EXEMPT",
                reason: "Grandfathered Admins already have perpetual exempt Admin access.",
            };
        }

        if (!user.roles.includes("admin")) {
            return {
                eligible: false,
                reasonCode: "ADMIN_ROLE_REQUIRED",
                reason: "Only Admins with an existing paid subscription may renew. Please apply as an Admin first.",
            };
        }

        if (user.activeRole !== "user" && user.activeRole !== "admin") {
            return {
                eligible: false,
                reasonCode: "INVALID_ACTIVE_ROLE",
                reason: "Switch to your User or Admin role to renew your Admin subscription.",
            };
        }

        if (!subscription || !subscription.id) {
            return {
                eligible: false,
                reasonCode: "ADMIN_SUBSCRIPTION_REQUIRED",
                reason: "No existing paid Admin subscription record exists to renew.",
            };
        }

        return { eligible: true };
    }
}

