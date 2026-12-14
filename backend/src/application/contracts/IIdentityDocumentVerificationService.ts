import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";

export type IdentityVerificationReviewMode =
    | "manual"
    | "guardduty"
    | "disabled";

export interface IdentityDocumentReviewEvaluation {
    documentReviewAvailable: boolean;
    canApproveApplication: boolean;
    statusCode: string;
    reason: string;
    reviewMode?: IdentityVerificationReviewMode;
    deliveryMode?: "attachment";
    expiresInSeconds?: number;
}

export interface IssuedIdentityDocumentAccess {
    documentId: string;
    documentType: AdminIdentityDocument["documentType"];
    verifiedMimeType: AdminIdentityDocument["verifiedMimeType"];
    accessUrl: string;
    signedUrl: string;
    expiresInSeconds: number;
    expiresAt: Date;
    deliveryMode: "attachment";
}

export interface IIdentityDocumentVerificationService {
    readonly reviewMode?: IdentityVerificationReviewMode;

    evaluateReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IdentityDocumentReviewEvaluation>;

    issueReviewerDocumentAccess?(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IssuedIdentityDocumentAccess>;

    issueOwnerDocumentAccess?(
        document: AdminIdentityDocument | null
    ): Promise<IssuedIdentityDocumentAccess>;

    assertSafeForApplicationApproval(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<void>;
}
