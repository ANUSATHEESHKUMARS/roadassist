import type {
    IIdentityDocumentVerificationService,
    IdentityDocumentReviewEvaluation,
    IssuedIdentityDocumentAccess,
} from "../../application/contracts/IIdentityDocumentVerificationService.ts";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { hasValidAttachedDocumentLink } from "./identityDocumentAccessHelper.ts";

export const IDENTITY_DOCUMENT_REVIEW_UNAVAILABLE_REASON =
    "Identity document review is unavailable because automated malware scanning and isolated safe document delivery are not configured for this environment.";

export const IDENTITY_VERIFICATION_UNAVAILABLE_REASON =
    "Application approval is blocked because mandatory malware scanning and safe identity document verification are unavailable in the current environment.";

/**
 * Production fail-closed document verification guard.
 * Used when ADMIN_IDENTITY_SCAN_PROVIDER is not configured or incomplete.
 */
export class FailClosedIdentityDocumentVerificationService
    implements IIdentityDocumentVerificationService
{
    readonly reviewMode = "disabled" as const;

    async evaluateReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IdentityDocumentReviewEvaluation> {
        if (!hasValidAttachedDocumentLink(document, application)) {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "disabled",
                statusCode: "INVALID_IDENTITY_DOCUMENT",
                reason: "Attached identity document record is missing, failed, or mismatched for this application.",
            };
        }

        return {
            documentReviewAvailable: false,
            canApproveApplication: false,
            reviewMode: "disabled",
            statusCode: "DOCUMENT_REVIEW_UNAVAILABLE",
            reason: IDENTITY_DOCUMENT_REVIEW_UNAVAILABLE_REASON,
        };
    }

    async issueReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IssuedIdentityDocumentAccess> {
        const evalResult = await this.evaluateReviewerDocumentAccess(
            document,
            application
        );
        throw new AppError(evalResult.reason, 503, evalResult.statusCode);
    }

    async issueOwnerDocumentAccess(): Promise<IssuedIdentityDocumentAccess> {
        throw new AppError(
            IDENTITY_DOCUMENT_REVIEW_UNAVAILABLE_REASON,
            503,
            "DOCUMENT_REVIEW_UNAVAILABLE"
        );
    }

    async assertSafeForApplicationApproval(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<void> {
        if (!hasValidAttachedDocumentLink(document, application)) {
            throw new AppError(
                "Attached identity document record is missing, failed, or not linked to this application",
                HttpStatusCode.CONFILCT,
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        throw new AppError(
            IDENTITY_VERIFICATION_UNAVAILABLE_REASON,
            503,
            "IDENTITY_VERIFICATION_UNAVAILABLE"
        );
    }
}
