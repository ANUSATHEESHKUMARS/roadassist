import type { IFileStorageService } from "../../application/contracts/IFileStorageService.js";
import type {
    IIdentityDocumentVerificationService,
    IdentityDocumentReviewEvaluation,
    IssuedIdentityDocumentAccess,
} from "../../application/contracts/IIdentityDocumentVerificationService.ts";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityScanStatus } from "../../domain/adminApplication/AdminApplicationStatus.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import type { IAdminIdentityDocumentRepository } from "../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
    hasValidAttachedDocumentLink,
    issueSignedAttachmentAccessForDocument,
} from "./identityDocumentAccessHelper.ts";

export interface GuardDutyVerificationOptions {
    documentUrlTtlSeconds: number;
    allowS3TagSync: boolean;
    clock?: () => Date;
}

const GUARDDUTY_TAG_KEY = "GuardDutyMalwareScanStatus";

function normalizeScanTagValue(rawTag: string | undefined): {
    status?: AdminIdentityScanStatus;
    failureReason?: string;
} {
    if (!rawTag) {
        return {};
    }
    const normalized = rawTag.trim().toUpperCase();
    if (normalized === "NO_THREATS_FOUND") {
        return { status: "clean" };
    }
    if (normalized === "THREATS_FOUND") {
        return {
            status: "infected",
            failureReason: "GuardDuty detected malware threat on S3 object",
        };
    }
    if (
        normalized === "UNSUPPORTED" ||
        normalized === "ACCESS_DENIED" ||
        normalized === "FAILED"
    ) {
        return {
            status: "failed",
            failureReason: `GuardDuty malware scan status: ${normalized}`,
        };
    }
    return {
        status: "failed",
        failureReason: `Unsupported GuardDuty scan tag value: ${normalized}`,
    };
}

export class GuardDutyIdentityDocumentVerificationService
    implements IIdentityDocumentVerificationService
{
    readonly reviewMode = "guardduty" as const;

    private readonly clock: () => Date;

    constructor(
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly fileStorageService: IFileStorageService,
        private readonly options: GuardDutyVerificationOptions
    ) {
        this.clock = options.clock ?? (() => new Date());
    }

    async evaluateReviewerDocumentAccess(
        document: AdminIdentityDocument | null,
        application: AdminApplication
    ): Promise<IdentityDocumentReviewEvaluation> {
        if (!hasValidAttachedDocumentLink(document, application)) {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "guardduty",
                statusCode: "INVALID_IDENTITY_DOCUMENT",
                reason: "Attached identity document record is missing, failed, or mismatched for this application.",
            };
        }

        const latestDoc = await this.trySyncPendingFromS3(
            document as AdminIdentityDocument
        );

        return this.buildEvaluationForDocument(latestDoc, {
            requireManualVerificationForApproval: true,
        });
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

        return this.issueSafeAttachmentAccess(
            document as AdminIdentityDocument
        );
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

        return this.issueSafeAttachmentAccess(document);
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

        const latestDoc = await this.trySyncPendingFromS3(
            document as AdminIdentityDocument
        );

        if (latestDoc.scanStatus === "infected") {
            throw new AppError(
                "Application cannot be approved because malware was detected in the identity document",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_INFECTED"
            );
        }

        if (latestDoc.scanStatus === "failed") {
            throw new AppError(
                "Application cannot be approved because identity document security scanning failed",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_SCAN_FAILED"
            );
        }

        if (latestDoc.scanStatus !== "clean") {
            throw new AppError(
                "Application cannot be approved while identity document malware scanning is still pending",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_SCAN_PENDING"
            );
        }

        if (!this.fileStorageService.getSignedAttachmentUrl) {
            throw new AppError(
                "Secure attachment delivery is unavailable",
                503,
                "DOCUMENT_REVIEW_UNAVAILABLE"
            );
        }

        if (!latestDoc.isIdentityVerified()) {
            throw new AppError(
                "Explicit manual identity verification confirmation is required before approving this application",
                HttpStatusCode.CONFILCT,
                "IDENTITY_VERIFICATION_INCOMPLETE"
            );
        }
    }

    private async issueSafeAttachmentAccess(
        document: AdminIdentityDocument
    ): Promise<IssuedIdentityDocumentAccess> {
        const latestDoc = await this.trySyncPendingFromS3(document);

        if (latestDoc.scanStatus === "infected") {
            throw new AppError(
                "Document access blocked: malware threat detected during security scan",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_INFECTED"
            );
        }

        if (latestDoc.scanStatus === "failed") {
            throw new AppError(
                "Document access blocked: security scan failed or could not verify file safety",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_SCAN_FAILED"
            );
        }

        if (latestDoc.scanStatus !== "clean") {
            throw new AppError(
                "Document access blocked: malware scan has not yet completed cleanly",
                HttpStatusCode.CONFILCT,
                "IDENTITY_DOCUMENT_SCAN_PENDING"
            );
        }

        // Cross-check object version / tag integrity when S3 tag sync is active
        if (
            this.options.allowS3TagSync &&
            this.fileStorageService.getObjectSecurityState
        ) {
            const liveState = await this.verifyLiveS3ObjectIntegrity(latestDoc);
            if (!liveState.ok) {
                throw new AppError(
                    liveState.reason,
                    HttpStatusCode.CONFILCT,
                    "IDENTITY_DOCUMENT_SCAN_FAILED"
                );
            }
        }

        return issueSignedAttachmentAccessForDocument({
            document: latestDoc,
            fileStorageService: this.fileStorageService,
            expiresInSeconds: this.options.documentUrlTtlSeconds,
            clock: this.clock,
            isStorageConfigured: () =>
                Boolean(this.fileStorageService.getSignedAttachmentUrl),
        });
    }

    private async trySyncPendingFromS3(
        document: AdminIdentityDocument
    ): Promise<AdminIdentityDocument> {
        if (
            !this.options.allowS3TagSync ||
            !this.fileStorageService.getObjectSecurityState ||
            !document.id ||
            (document.scanStatus !== "pending" &&
                document.scanStatus !== "scanning")
        ) {
            return document;
        }

        try {
            const meta = await this.fileStorageService.getObjectSecurityState(
                document.storageKey,
                document.objectVersionId
            );

            if (
                document.objectVersionId &&
                meta.versionId !== document.objectVersionId
            ) {
                const failed = await this.documentRepository.recordScanResult({
                    documentId: document.id,
                    scanStatus: "failed",
                    scanProvider: "guardduty",
                    scanReference: `s3-version-mismatch:${this.clock().getTime()}`,
                    scannedAt: this.clock(),
                    scanFailureReason:
                        "S3 object version does not match uploaded identity document version",
                });
                return failed ?? document;
            }

            if (document.objectETag && meta.eTag && meta.eTag !== document.objectETag) {
                const failed = await this.documentRepository.recordScanResult({
                    documentId: document.id,
                    scanStatus: "failed",
                    scanProvider: "guardduty",
                    scanReference: `s3-etag-mismatch:${this.clock().getTime()}`,
                    scannedAt: this.clock(),
                    scanFailureReason:
                        "S3 object ETag does not match uploaded identity document digest",
                });
                return failed ?? document;
            }

            const mappedTag = normalizeScanTagValue(
                meta.tags[GUARDDUTY_TAG_KEY]
            );
            if (!mappedTag.status) {
                return document;
            }

            const synced = await this.documentRepository.recordScanResult({
                documentId: document.id,
                scanStatus: mappedTag.status,
                scanProvider: "guardduty",
                scanReference: `s3-tag:${meta.versionId ?? meta.eTag ?? "verified"}`,
                scannedAt: this.clock(),
                ...(mappedTag.failureReason
                    ? { scanFailureReason: mappedTag.failureReason }
                    : {}),
                ...(document.objectVersionId
                    ? { expectedObjectVersionId: document.objectVersionId }
                    : {}),
                ...(document.objectETag
                    ? { expectedObjectETag: document.objectETag }
                    : {}),
            });

            return synced ?? document;
        } catch {
            // Fail closed without mutating DB to clean on S3 timeout/outage
            return document;
        }
    }

    private async verifyLiveS3ObjectIntegrity(
        document: AdminIdentityDocument
    ): Promise<{ ok: true } | { ok: false; reason: string }> {
        if (!this.fileStorageService.getObjectSecurityState) {
            return { ok: true };
        }

        try {
            const meta = await this.fileStorageService.getObjectSecurityState(
                document.storageKey,
                document.objectVersionId
            );

            if (
                document.objectVersionId &&
                meta.versionId !== document.objectVersionId
            ) {
                return {
                    ok: false,
                    reason: "S3 object version changed after upload; access blocked",
                };
            }

            if (document.objectETag && meta.eTag && meta.eTag !== document.objectETag) {
                return {
                    ok: false,
                    reason: "S3 object integrity digest changed; access blocked",
                };
            }

            const tagValue = meta.tags[GUARDDUTY_TAG_KEY];
            if (tagValue !== undefined) {
                const parsed = normalizeScanTagValue(tagValue);
                if (parsed.status && parsed.status !== "clean") {
                    return {
                        ok: false,
                        reason:
                            parsed.failureReason ??
                            "Live S3 scan tag indicates object is not clean",
                    };
                }
            }

            return { ok: true };
        } catch {
            return {
                ok: false,
                reason: "Unable to verify live S3 object integrity for attachment delivery",
            };
        }
    }

    private buildEvaluationForDocument(
        document: AdminIdentityDocument,
        opts: { requireManualVerificationForApproval: boolean }
    ): IdentityDocumentReviewEvaluation {
        if (!this.fileStorageService.getSignedAttachmentUrl) {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "guardduty",
                statusCode: "DOCUMENT_REVIEW_UNAVAILABLE",
                reason: "Secure attachment document delivery service is unavailable.",
            };
        }

        if (document.scanStatus === "infected") {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "guardduty",
                statusCode: "IDENTITY_DOCUMENT_INFECTED",
                reason:
                    document.scanFailureReason ??
                    "Security scan detected a threat in the uploaded identity document. Do not open; reject the application if appropriate.",
            };
        }

        if (document.scanStatus === "failed") {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "guardduty",
                statusCode: "IDENTITY_DOCUMENT_SCAN_FAILED",
                reason:
                    document.scanFailureReason ??
                    "Security scan failed or could not verify the uploaded document. Trigger a controlled rescan or reject.",
            };
        }

        if (document.scanStatus !== "clean") {
            return {
                documentReviewAvailable: false,
                canApproveApplication: false,
                reviewMode: "guardduty",
                statusCode: "IDENTITY_DOCUMENT_SCAN_PENDING",
                reason: "Identity document malware scan is pending completion. Refresh status or trigger a controlled rescan.",
            };
        }

        const verified = opts.requireManualVerificationForApproval
            ? document.isIdentityVerified()
            : true;

        return {
            documentReviewAvailable: true,
            canApproveApplication: verified,
            reviewMode: "guardduty",
            statusCode: verified
                ? "IDENTITY_VERIFIED"
                : "IDENTITY_VERIFICATION_INCOMPLETE",
            reason: verified
                ? "Malware scan passed and identity proof has been manually verified."
                : "Malware scan passed. Download the identity proof securely and confirm manual identity verification before approving.",
            deliveryMode: "attachment",
            expiresInSeconds: this.options.documentUrlTtlSeconds,
        };
    }
}

