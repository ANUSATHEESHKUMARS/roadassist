import { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { IAdminApplicationRepository } from "../../domain/repositories/IAdminApplicationRepository.ts";
import type { User } from "../../domain/User/entities/User.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { BadRequest } from "../../shared/errors/BadRequestError.ts";
import { ForbiddenError } from "../../shared/errors/ForbiddenError.ts";
import { UnauthorizedError } from "../../shared/errors/UnauthorizedError.ts";
import type { AdminIdentityScanConfig } from "../constants/adminApplicationConfig.ts";
import { HttpStatusCode } from "../enum/httpCodes.ts";

export interface VerifiedApplicantAccount {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
}

export function assertAccountStatusActive(user: User | null): User {
    if (!user || !user.userId) {
        throw new UnauthorizedError(
            "Authenticated account not found",
            "AUTHENTICATION_REQUIRED"
        );
    }

    if (user.status !== "active") {
        throw new ForbiddenError(
            "Account is blocked from Admin application operations",
            "ACCOUNT_BLOCKED"
        );
    }

    return user;
}

export function assertApplicantOnboardingEligibility(
    user: User
): VerifiedApplicantAccount {
    if (user.roles.includes("superadmin")) {
        throw new ForbiddenError(
            "Super Admin accounts cannot submit Admin applications",
            "ADMIN_APPLICANT_NOT_ELIGIBLE"
        );
    }

    if (user.roles.includes("admin")) {
        throw new ForbiddenError(
            "Accounts that already hold the Admin role cannot submit new Admin applications",
            "ADMIN_APPLICANT_NOT_ELIGIBLE"
        );
    }

    if (!user.roles.includes("user") || user.activeRole !== "user") {
        throw new ForbiddenError(
            "Applicant must be acting under an assigned active user role",
            "ADMIN_APPLICANT_NOT_ELIGIBLE"
        );
    }

    const fullName =
        typeof user.fullName === "string" ? user.fullName.trim() : "";
    const email = typeof user.email === "string" ? user.email.trim() : "";
    const phoneNumber =
        typeof user.phoneNumber === "string" ? user.phoneNumber.trim() : "";

    const missingFields: string[] = [];
    if (!fullName) missingFields.push("fullName");
    if (!email) missingFields.push("email");
    if (!phoneNumber) missingFields.push("phoneNumber");

    if (missingFields.length > 0) {
        throw new BadRequest(
            `Please complete your account profile before applying for Admin. Missing required field(s): ${missingFields.join(", ")}`,
            "ADMIN_PROFILE_INCOMPLETE"
        );
    }

    return {
        userId: user.userId ?? "",
        fullName,
        email,
        phoneNumber,
    };
}

export function assertIdentityVerificationSubmissionAllowed(
    userId: string,
    scanConfig: AdminIdentityScanConfig
): void {
    if (!scanConfig || scanConfig.provider === "disabled") {
        throw new AppError(
            "Admin identity document uploads and application submissions are currently unavailable because identity verification is disabled",
            503,
            "IDENTITY_VERIFICATION_UNAVAILABLE"
        );
    }

    if (scanConfig.provider === "guardduty") {
        return;
    }

    if (scanConfig.provider === "manual") {
        if (!scanConfig.isProduction) {
            return;
        }

        if (!scanConfig.allowManualInProduction) {
            throw new AppError(
                "Manual Admin identity verification is not enabled for production",
                503,
                "IDENTITY_VERIFICATION_UNAVAILABLE"
            );
        }

        const normalizedUserId = userId.trim().toLowerCase();
        if (
            !normalizedUserId ||
            scanConfig.allowedManualUserIds.size === 0 ||
            !scanConfig.allowedManualUserIds.has(normalizedUserId)
        ) {
            throw new ForbiddenError(
                "Manual Admin verification in production is restricted to approved demonstration accounts",
                "ADMIN_DEMO_ACCOUNT_REQUIRED"
            );
        }
        return;
    }

    throw new AppError(
        "Unsupported identity verification provider configuration",
        503,
        "IDENTITY_VERIFICATION_UNAVAILABLE"
    );
}

export async function assertNoActiveOrCooldownBlocks(
    userId: string,
    applicationRepository: IAdminApplicationRepository,
    now: Date
): Promise<void> {
    const activeApplication =
        await applicationRepository.findActiveByUserId(userId);
    if (activeApplication) {
        if (activeApplication.isApprovalExpired(now)) {
            if (activeApplication.id) {
                await applicationRepository.expireElapsedApprovalById(
                    activeApplication.id,
                    now
                );
            }
        } else {
            throw new AppError(
                `An Admin application in '${activeApplication.status}' status already exists`,
                HttpStatusCode.CONFILCT,
                "ADMIN_APPLICATION_ALREADY_EXISTS"
            );
        }
    }

    const latestRejected =
        await applicationRepository.findLatestRejectedByUserId(userId);
    const cooldown = AdminApplication.evaluateReapplicationCooldown(
        latestRejected,
        now
    );
    if (!cooldown.allowed) {
        if (cooldown.missingRejectionTimestamp) {
            throw new AppError(
                "Previous rejection record lacks a verified review timestamp; reapplication eligibility cannot be verified",
                HttpStatusCode.CONFILCT,
                "ADMIN_REJECTION_METADATA_INVALID"
            );
        }
        if (cooldown.nextEligibleAt) {
            throw new ForbiddenError(
                `You may reapply after 7 days from rejection. Next eligible timestamp: ${cooldown.nextEligibleAt.toISOString()}`,
                "ADMIN_APPLICATION_REAPPLY_TOO_EARLY"
            );
        }
    }
}

