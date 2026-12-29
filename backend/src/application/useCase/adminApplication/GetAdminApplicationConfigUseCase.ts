import {
    type AdminIdentityScanConfig,
    isUnapprovedOrDraftTermsVersion,
    resolveAdminApplicationTermsVersion,
} from "../../constants/adminApplicationConfig.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.ts";
import {
    assertAccountStatusActive,
    assertApplicantOnboardingEligibility,
    assertIdentityVerificationSubmissionAllowed,
} from "../../services/AdminApplicantEligibilityPolicy.ts";
import { validateApplicationObjectId } from "../../validators/AdminApplicationValidator.ts";

export interface AdminApplicationConfigResponseDTO {
    termsAvailable: boolean;
    termsVersion?: string;
    isDraftTerms: boolean;
    termsUnavailableReason?: string;
    profileComplete: boolean;
    missingProfileFields: string[];
    canApplyByRole: boolean;
    roleEligibilityReason?: string;
}

export class GetAdminApplicationConfigUseCase {
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly identityScanConfig: AdminIdentityScanConfig
    ) {}

    async execute(rawUserId: string): Promise<AdminApplicationConfigResponseDTO> {
        const userId = validateApplicationObjectId(
            rawUserId,
            "user ID",
            "AUTHENTICATION_REQUIRED"
        );
        const user = assertAccountStatusActive(
            await this.userRepository.findById(userId)
        );

        let termsAvailable = false;
        let termsVersion: string | undefined;
        let isDraftTerms = false;
        let termsUnavailableReason: string | undefined;

        try {
            const resolved = resolveAdminApplicationTermsVersion();
            termsAvailable = true;
            termsVersion = resolved;
            isDraftTerms = isUnapprovedOrDraftTermsVersion(resolved);
        } catch (err: unknown) {
            termsUnavailableReason =
                err instanceof Error
                    ? err.message
                    : "Admin application terms are not available";
        }

        const missingProfileFields: string[] = [];
        if (!user.fullName || user.fullName.trim().length === 0) {
            missingProfileFields.push("fullName");
        }
        if (!user.email || user.email.trim().length === 0) {
            missingProfileFields.push("email");
        }
        if (!user.phoneNumber || user.phoneNumber.trim().length === 0) {
            missingProfileFields.push("phoneNumber");
        }

        let canApplyByRole = false;
        let roleEligibilityReason: string | undefined;

        try {
            assertApplicantOnboardingEligibility(user);
            assertIdentityVerificationSubmissionAllowed(
                userId,
                this.identityScanConfig
            );
            canApplyByRole = true;
        } catch (err: unknown) {
            roleEligibilityReason =
                err instanceof Error
                    ? err.message
                    : "Account is not eligible to submit an Admin application";
        }

        return {
            termsAvailable,
            ...(termsVersion !== undefined ? { termsVersion } : {}),
            isDraftTerms,
            ...(termsUnavailableReason !== undefined
                ? { termsUnavailableReason }
                : {}),
            profileComplete: missingProfileFields.length === 0,
            missingProfileFields,
            canApplyByRole,
            ...(roleEligibilityReason !== undefined
                ? { roleEligibilityReason }
                : {}),
        };
    }
}

