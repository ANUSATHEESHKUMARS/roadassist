import { DomainError } from "../errors/DomainError.ts";
import {
    ADMIN_REJECTION_REASON_MAX_LENGTH,
    ADMIN_REJECTION_REASON_MIN_LENGTH,
    calculateApprovalExpiresAt,
    calculateReapplicationEligibleAt,
    isAdminApplicationStatus,
    isAdminIdentityDocumentType,
    type AdminApplicationStatus,
    type AdminIdentityDocumentType,
} from "./AdminApplicationStatus.ts";

export const ADMIN_ADDRESS_MIN_LENGTH = 10;
export const ADMIN_ADDRESS_MAX_LENGTH = 500;
export const ADMIN_OCCUPATION_MIN_LENGTH = 2;
export const ADMIN_OCCUPATION_MAX_LENGTH = 100;
export const ADMIN_EXPERIENCE_MAX_LENGTH = 1000;
export const ADMIN_MOTIVATION_MIN_LENGTH = 20;
export const ADMIN_MOTIVATION_MAX_LENGTH = 2000;

export interface AdminApplicationProps {
    id?: string;
    userId: string;
    applicantFullName: string;
    applicantEmail: string;
    applicantPhoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: string;
    identityDocumentType: AdminIdentityDocumentType;
    termsAccepted: true;
    termsAcceptedAt: Date;
    termsVersion: string;
    status: AdminApplicationStatus;
    rejectionReason?: string;
    reviewedBy?: string;
    reviewedAt?: Date;
    approvalExpiresAt?: Date;
    withdrawnAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface CreateAdminApplicationParams {
    userId: string;
    applicantFullName: string;
    applicantEmail: string;
    applicantPhoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: string;
    identityDocumentType: AdminIdentityDocumentType;
    termsAccepted: true;
    termsAcceptedAt: Date;
    termsVersion: string;
}

export interface ReapplicationCooldownCheckResult {
    allowed: boolean;
    nextEligibleAt?: Date;
    missingRejectionTimestamp?: boolean;
}

export function normalizeRequiredBoundedText(
    value: unknown,
    fieldLabel: string,
    minLength: number,
    maxLength: number,
    errorCode = "INVALID_APPLICATION_FIELD"
): string {
    if (typeof value !== "string") {
        throw new DomainError(`${fieldLabel} must be a string`, errorCode);
    }

    const trimmed = value.trim();
    if (trimmed.length < minLength || trimmed.length > maxLength) {
        throw new DomainError(
            `${fieldLabel} must be between ${minLength} and ${maxLength} characters`,
            errorCode
        );
    }

    return trimmed;
}

export function normalizeOptionalBoundedText(
    value: unknown,
    fieldLabel: string,
    maxLength: number,
    errorCode = "INVALID_APPLICATION_FIELD"
): string | undefined {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value !== "string") {
        throw new DomainError(`${fieldLabel} must be a string`, errorCode);
    }

    const trimmed = value.trim();
    if (trimmed.length === 0) {
        return undefined;
    }

    if (trimmed.length > maxLength) {
        throw new DomainError(
            `${fieldLabel} must not exceed ${maxLength} characters`,
            errorCode
        );
    }

    return trimmed;
}

export class AdminApplication {
    private readonly props: AdminApplicationProps;

    constructor(props: AdminApplicationProps) {
        const userId =
            typeof props.userId === "string" ? props.userId.trim() : "";
        if (!userId) {
            throw new DomainError(
                "Applicant userId is required",
                "INVALID_APPLICATION_OWNER"
            );
        }

        const applicantFullName = normalizeRequiredBoundedText(
            props.applicantFullName,
            "Applicant full name",
            1,
            200,
            "ADMIN_PROFILE_INCOMPLETE"
        );
        const applicantEmail = normalizeRequiredBoundedText(
            props.applicantEmail,
            "Applicant email",
            3,
            320,
            "ADMIN_PROFILE_INCOMPLETE"
        );
        const applicantPhoneNumber = normalizeRequiredBoundedText(
            props.applicantPhoneNumber,
            "Applicant phone number",
            5,
            30,
            "ADMIN_PROFILE_INCOMPLETE"
        );

        const address = normalizeRequiredBoundedText(
            props.address,
            "Residential address",
            ADMIN_ADDRESS_MIN_LENGTH,
            ADMIN_ADDRESS_MAX_LENGTH
        );
        const occupation = normalizeRequiredBoundedText(
            props.occupation,
            "Current occupation",
            ADMIN_OCCUPATION_MIN_LENGTH,
            ADMIN_OCCUPATION_MAX_LENGTH
        );
        const managementExperience = normalizeOptionalBoundedText(
            props.managementExperience,
            "Previous management experience",
            ADMIN_EXPERIENCE_MAX_LENGTH
        );
        const motivation = normalizeRequiredBoundedText(
            props.motivation,
            "Motivation",
            ADMIN_MOTIVATION_MIN_LENGTH,
            ADMIN_MOTIVATION_MAX_LENGTH
        );

        const identityDocumentId =
            typeof props.identityDocumentId === "string"
                ? props.identityDocumentId.trim()
                : "";
        if (!identityDocumentId) {
            throw new DomainError(
                "Identity document reference is required",
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        if (!isAdminIdentityDocumentType(props.identityDocumentType)) {
            throw new DomainError(
                "Unsupported identity document type",
                "UNSUPPORTED_IDENTITY_DOCUMENT_TYPE"
            );
        }

        if (props.termsAccepted !== true) {
            throw new DomainError(
                "Terms and conditions must be accepted explicitly",
                "ADMIN_TERMS_NOT_ACCEPTED"
            );
        }

        if (
            !(props.termsAcceptedAt instanceof Date) ||
            Number.isNaN(props.termsAcceptedAt.getTime())
        ) {
            throw new DomainError(
                "Valid terms acceptance timestamp is required",
                "ADMIN_TERMS_NOT_ACCEPTED"
            );
        }

        const termsVersion = normalizeRequiredBoundedText(
            props.termsVersion,
            "Terms version",
            1,
            100,
            "ADMIN_TERMS_NOT_ACCEPTED"
        );

        if (!isAdminApplicationStatus(props.status)) {
            throw new DomainError(
                "Invalid Admin application status",
                "INVALID_APPLICATION_STATUS"
            );
        }

        if (
            props.status === "withdrawn" &&
            (!(props.withdrawnAt instanceof Date) ||
                Number.isNaN(props.withdrawnAt.getTime()))
        ) {
            throw new DomainError(
                "Withdrawn application must include withdrawnAt timestamp",
                "INVALID_APPLICATION_STATUS"
            );
        }

        this.props = {
            ...(props.id !== undefined ? { id: props.id } : {}),
            userId,
            applicantFullName,
            applicantEmail,
            applicantPhoneNumber,
            address,
            occupation,
            ...(managementExperience !== undefined
                ? { managementExperience }
                : {}),
            motivation,
            identityDocumentId,
            identityDocumentType: props.identityDocumentType,
            termsAccepted: true,
            termsAcceptedAt: props.termsAcceptedAt,
            termsVersion,
            status: props.status,
            ...(props.rejectionReason !== undefined
                ? { rejectionReason: props.rejectionReason }
                : {}),
            ...(props.reviewedBy !== undefined
                ? { reviewedBy: props.reviewedBy }
                : {}),
            ...(props.reviewedAt !== undefined
                ? { reviewedAt: props.reviewedAt }
                : {}),
            ...(props.approvalExpiresAt !== undefined
                ? { approvalExpiresAt: props.approvalExpiresAt }
                : {}),
            ...(props.withdrawnAt !== undefined
                ? { withdrawnAt: props.withdrawnAt }
                : {}),
            ...(props.createdAt !== undefined
                ? { createdAt: props.createdAt }
                : {}),
            ...(props.updatedAt !== undefined
                ? { updatedAt: props.updatedAt }
                : {}),
        };
    }

    static createNew(params: CreateAdminApplicationParams): AdminApplication {
        return new AdminApplication({
            ...params,
            status: "pending",
        });
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get userId(): string {
        return this.props.userId;
    }

    get applicantFullName(): string {
        return this.props.applicantFullName;
    }

    get applicantEmail(): string {
        return this.props.applicantEmail;
    }

    get applicantPhoneNumber(): string {
        return this.props.applicantPhoneNumber;
    }

    get address(): string {
        return this.props.address;
    }

    get occupation(): string {
        return this.props.occupation;
    }

    get managementExperience(): string | undefined {
        return this.props.managementExperience;
    }

    get motivation(): string {
        return this.props.motivation;
    }

    get identityDocumentId(): string {
        return this.props.identityDocumentId;
    }

    get identityDocumentType(): AdminIdentityDocumentType {
        return this.props.identityDocumentType;
    }

    get termsAccepted(): true {
        return this.props.termsAccepted;
    }

    get termsAcceptedAt(): Date {
        return this.props.termsAcceptedAt;
    }

    get termsVersion(): string {
        return this.props.termsVersion;
    }

    get status(): AdminApplicationStatus {
        return this.props.status;
    }

    get rejectionReason(): string | undefined {
        return this.props.rejectionReason;
    }

    get reviewedBy(): string | undefined {
        return this.props.reviewedBy;
    }

    get reviewedAt(): Date | undefined {
        return this.props.reviewedAt;
    }

    get approvalExpiresAt(): Date | undefined {
        return this.props.approvalExpiresAt;
    }

    get withdrawnAt(): Date | undefined {
        return this.props.withdrawnAt;
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    hasMissingApprovalExpiryMetadata(): boolean {
        return (
            this.props.status === "approved" &&
            (!(this.props.approvalExpiresAt instanceof Date) ||
                Number.isNaN(this.props.approvalExpiresAt.getTime()))
        );
    }

    isApprovalExpired(now: Date): boolean {
        if (this.props.status === "expired") {
            return true;
        }
        if (this.props.status !== "approved") {
            return false;
        }
        if (
            !(this.props.approvalExpiresAt instanceof Date) ||
            Number.isNaN(this.props.approvalExpiresAt.getTime())
        ) {
            return false;
        }

        return now.getTime() >= this.props.approvalExpiresAt.getTime();
    }

    isApprovalCurrentlyValid(now: Date): boolean {
        if (this.props.status !== "approved") {
            return false;
        }
        if (this.hasMissingApprovalExpiryMetadata()) {
            return false;
        }

        return !this.isApprovalExpired(now);
    }

    getEffectiveStatus(now: Date): AdminApplicationStatus {
        if (this.isApprovalExpired(now)) {
            return "expired";
        }

        return this.props.status;
    }

    approve(reviewerId: string, now: Date): AdminApplication {
        if (this.props.status !== "pending") {
            throw new DomainError(
                "Only pending Admin applications can be approved",
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        const trimmedReviewerId =
            typeof reviewerId === "string" ? reviewerId.trim() : "";
        if (!trimmedReviewerId) {
            throw new DomainError(
                "Reviewer identity is required",
                "INVALID_REVIEWER_ID"
            );
        }

        if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
            throw new DomainError(
                "Valid approval timestamp is required",
                "INVALID_APPLICATION_STATUS"
            );
        }

        return new AdminApplication({
            ...this.props,
            status: "approved",
            reviewedBy: trimmedReviewerId,
            reviewedAt: now,
            approvalExpiresAt: calculateApprovalExpiresAt(now),
        });
    }

    reject(reviewerId: string, rawReason: unknown, now: Date): AdminApplication {
        if (this.props.status !== "pending") {
            throw new DomainError(
                "Only pending Admin applications can be rejected",
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        const trimmedReviewerId =
            typeof reviewerId === "string" ? reviewerId.trim() : "";
        if (!trimmedReviewerId) {
            throw new DomainError(
                "Reviewer identity is required",
                "INVALID_REVIEWER_ID"
            );
        }

        if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
            throw new DomainError(
                "Valid rejection timestamp is required",
                "INVALID_APPLICATION_STATUS"
            );
        }

        const rejectionReason = normalizeRequiredBoundedText(
            rawReason,
            "Rejection reason",
            ADMIN_REJECTION_REASON_MIN_LENGTH,
            ADMIN_REJECTION_REASON_MAX_LENGTH,
            "INVALID_REJECTION_REASON"
        );

        return new AdminApplication({
            ...this.props,
            status: "rejected",
            rejectionReason,
            reviewedBy: trimmedReviewerId,
            reviewedAt: now,
        });
    }

    markExpired(): AdminApplication {
        if (this.props.status !== "approved") {
            throw new DomainError(
                "Only approved Admin applications can transition to expired",
                "INVALID_APPLICATION_STATUS"
            );
        }

        return new AdminApplication({
            ...this.props,
            status: "expired",
        });
    }

    withdraw(now: Date): AdminApplication {
        if (this.props.status !== "pending") {
            throw new DomainError(
                "Only pending Admin applications can be withdrawn",
                "ADMIN_APPLICATION_NOT_PENDING"
            );
        }

        if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
            throw new DomainError(
                "Valid withdrawnAt timestamp is required",
                "INVALID_APPLICATION_STATUS"
            );
        }

        return new AdminApplication({
            ...this.props,
            status: "withdrawn",
            withdrawnAt: now,
        });
    }

    getEffectiveRejectionTimestamp(): Date | undefined {
        if (this.props.status !== "rejected") {
            return undefined;
        }

        return this.props.reviewedAt;
    }

    static evaluateReapplicationCooldown(
        latestRejectedApplication: AdminApplication | null,
        now: Date
    ): ReapplicationCooldownCheckResult {
        if (!latestRejectedApplication) {
            return { allowed: true };
        }

        const rejectedAt =
            latestRejectedApplication.getEffectiveRejectionTimestamp();
        if (!rejectedAt) {
            return {
                allowed: false,
                missingRejectionTimestamp: true,
            };
        }

        const nextEligibleAt = calculateReapplicationEligibleAt(rejectedAt);
        if (now.getTime() < nextEligibleAt.getTime()) {
            return {
                allowed: false,
                nextEligibleAt,
            };
        }

        return { allowed: true };
    }
}

