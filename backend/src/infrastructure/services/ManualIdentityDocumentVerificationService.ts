import type { IFileStorageService } from "../../application/contracts/IFileStorageService.js";
import type {
    IIdentityDocumentVerificationService,
    IdentityDocumentReviewEvaluation,
    IssuedIdentityDocumentAccess,
} from "../../application/contracts/IIdentityDocumentVerificationService.ts";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
    hasConfiguredPrivateS3Storage,
    hasValidAttachedDocumentLink,
    issueSignedAttachmentAccessForDocument,
} from "./identityDocumentAccessHelper.ts";

export const MANUAL_REVIEW_SECURITY_NOTICE =
    "Manual document review. This document has not undergone automated malware scanning.";

export const MANUAL_VERIFIED_NOTICE =
    "Identity proof has been manually verified by a Super Admin. Automated malware scanning was bypassed in configured manual review mode.";

export interface ManualVerificationOptions {
    documentUrlTtlSeconds: number;
    isStorageConfigured?: () => boolean;
    clock?: () => Date;
}

/**
 * Explicit non-production manual identity verification service.
 * Allows authorized Super Admins to download private identity proofs via
 * short-lived attachment URLs and manually verify identity before approval,
 * while preserving ownership checks, S3 configuration guards, and hard blocks
 * on any document previously flagged as infected.
 */
export class ManualIdentityDocumentVerificationService
    implements IIdentityDocumentVerificationService
{
    readonly reviewMode = "manual" as const;

    private readonly clock: () => Date;
    private readonly isStorageConfigured: () => boolean;

    constructor(
        private readonly fileStorageService: IFileStorageService,
        private readonly options: ManualVerificationOptions
    ) {
        this.clock = options.clock ?? (() => new Date());
        this.isStorageConfigured =
            options.isStorageConfigured ?? hasConfiguredPrivateS3Storage;
    }

    async evaluateReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IdentityDocumentReviewEvaluation> {
        if (!hasValidAttachedDocumentLink(document, application)) {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "manual",
                statusCode: "INVALID_IDENTITY_DOCUMENT",
                reason: "Attached identity document record is missing, failed, or mismatched for this application.",
            };
        }

        const attachedDoc = document as AdminIdentityDocument;

        if (attachedDoc.scanStatus === "infected") {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "manual",
                statusCode: "IDENTITY_DOCUMENT_INFECTED",
                reason:
                    attachedDoc.scanFailureReason ??
                    "Security scan detected a threat in the uploaded identity document. Access and approval remain blocked.",
            };
        }

        if (
            !this.isStorageConfigured() ||
            !this.fileStorageService.getSignedAttachmentUrl
        ) {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "manual",
                statusCode: "DOCUMENT_REVIEW_UNAVAILABLE",
                reason: "Secure S3 attachment delivery is unavailable because private storage configuration is incomplete.",
            };
        }

        const verified = attachedDoc.isIdentityVerified();

        return {
            documentReviewAvailable: true,
            canApproveApplication: verified,
            reviewMode: "manual",
            statusCode: verified
                ? "IDENTITY_VERIFIED"
                : "MANUAL_REVIEW_REQUIRED",
            reason: verified
                ? MANUAL_VERIFIED_NOTICE
                : MANUAL_REVIEW_SECURITY_NOTICE,
            deliveryMode: "attachment",
            expiresInSeconds: this.options.documentUrlTtlSeconds,
        };
    }

    async issueReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IssuedIdentityDocumentAccess> {
        if (!hasValidAttachedDocumentLink(document, application)) {
            throw new AppError(
                "Attached identity document record is missing, failed, or not linked to this application",
                HttpStatusCode.CONFILCT,
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        const attachedDoc = document as AdminIdentityDocument;
        this.assertNotKnownInfected(attachedDoc);

        return issueSignedAttachmentAccessForDocument({
            document: attachedDoc,
            fileStorageService: this.fileStorageService,
            expiresInSeconds: this.options.documentUrlTtlSeconds,
            clock: this.clock,
            isStorageConfigured: this.isStorageConfigured,
        });
    }

    async issueOwnerDocumentAccess(
        document: AdminIdentityDocument | null
    ): Promise<IssuedIdentityDocumentAccess> {
        if (!document || !document.id || document.uploadStatus === "failed") {
            throw new AppError(
                "Identity document is unavailable or failed upload",
                HttpStatusCode.CONFILCT,
                "INVALID_IDENTITY_DOCUMENT"
            );
        }

        this.assertNotKnownInfected(document);

        return issueSignedAttachmentAccessForDocument({
            document,
            fileStorageService: this.fileStorageService,
            expiresInSeconds: this.options.documentUrlTtlSeconds,
            clock: this.clock,
            isStorageConfigured: this.isStorageConfigured,
        });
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

        const attachedDoc = document as AdminIdentityDocument;
        this.assertNotKnownInfected(attachedDoc);

        if (
            !this.isStorageConfigured() ||
            !this.fileStorageService.getSignedAttachmentUrl
        ) {
            throw new AppError(
                "Secure S3 attachment delivery is unavailable",
                503,
                "DOCUMENT_REVIEW_UNAVAILABLE"
            );
        }

        if (!attachedDoc.isIdentityVerified()) {
            throw new AppError(
                "Explicit manual identity verification confirmation is required before approving this application",
                HttpStatusCode.CONFILCT,
                "IDENTITY_VERIFICATION_INCOMPLETE"
            );
        }
    }

    private assertNotKnownInfected(document: AdminIdentityDocument): void {
        if (document.scanStatus === "infected") {
            throw new AppError(
                "Document access and approval are blocked because malware was previously detected in this file",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_INFECTED"
            );
        }
    }
}

