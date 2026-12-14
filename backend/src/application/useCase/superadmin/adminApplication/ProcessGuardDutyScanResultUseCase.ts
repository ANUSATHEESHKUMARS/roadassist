import crypto from "node:crypto";
import type { AdminIdentityScanStatus } from "../../../../domain/adminApplication/AdminApplicationStatus.ts";
import type { IAdminIdentityDocumentRepository } from "../../../../domain/repositories/IAdminIdentityDocumentRepository.ts";
import { HttpStatusCode } from "../../../enum/httpCodes.ts";
import { AppError } from "../../../../shared/errors/AppError.ts";
import { BadRequest } from "../../../../shared/errors/BadRequestError.ts";
import { UnauthorizedError } from "../../../../shared/errors/UnauthorizedError.ts";

export interface GuardDutyScanWebhookConfig {
    webhookSecret?: string;
    expectedBucketName: string;
    expectedRegion: string;
    expectedAwsAccountId?: string;
}

export interface ProcessGuardDutyScanWebhookResult {
    processed: boolean;
    duplicate?: boolean;
    ignoredReason?: string;
    documentId?: string;
    scanStatus?: AdminIdentityScanStatus;
}

function timingSafeEqualToken(provided: string, expected: string): boolean {
    const digestA = crypto.createHash("sha256").update(provided, "utf8").digest();
    const digestB = crypto.createHash("sha256").update(expected, "utf8").digest();
    return crypto.timingSafeEqual(digestA, digestB);
}

function verifyWebhookAuthHeader(
    authHeader: unknown,
    webhookSecretHeader: unknown,
    expectedSecret: string | undefined
): void {
    if (!expectedSecret || expectedSecret.trim().length < 32) {
        throw new AppError(
            "GuardDuty scan webhook is not configured",
            503,
            "GUARDDUTY_WEBHOOK_NOT_CONFIGURED"
        );
    }

    let candidateToken = "";
    if (typeof webhookSecretHeader === "string" && webhookSecretHeader.trim()) {
        candidateToken = webhookSecretHeader.trim();
    } else if (
        typeof authHeader === "string" &&
        authHeader.toLowerCase().startsWith("bearer ")
    ) {
        candidateToken = authHeader.slice(7).trim();
    }

    if (!candidateToken || !timingSafeEqualToken(candidateToken, expectedSecret)) {
        throw new UnauthorizedError(
            "Invalid GuardDuty webhook authentication credential",
            "INVALID_GUARDDUTY_WEBHOOK_AUTH"
        );
    }
}

function normalizeETag(rawETag: unknown): string | undefined {
    if (typeof rawETag !== "string") return undefined;
    const stripped = rawETag.replace(/^"+|"+$/g, "").trim();
    return stripped || undefined;
}

function mapGuardDutyResultStatus(
    scanStatus: unknown,
    resultStatus: unknown
): { status: AdminIdentityScanStatus; failureReason?: string } {
    const normalizedScan =
        typeof scanStatus === "string" ? scanStatus.trim().toUpperCase() : "";
    const normalizedResult =
        typeof resultStatus === "string" ? resultStatus.trim().toUpperCase() : "";

    if (normalizedScan === "COMPLETED" && normalizedResult === "NO_THREATS_FOUND") {
        return { status: "clean" };
    }

    if (normalizedResult === "THREATS_FOUND") {
        return {
            status: "infected",
            failureReason: "GuardDuty detected malware threat(s) in uploaded file",
        };
    }

    return {
        status: "failed",
        failureReason: `GuardDuty scan status=${normalizedScan || "UNKNOWN"}, result=${normalizedResult || "UNKNOWN"}`,
    };
}

export class ProcessGuardDutyScanResultUseCase {
    constructor(
        private readonly documentRepository: IAdminIdentityDocumentRepository,
        private readonly config: GuardDutyScanWebhookConfig
    ) {}

    async execute(params: {
        authorizationHeader: unknown;
        webhookSecretHeader: unknown;
        payload: unknown;
    }): Promise<ProcessGuardDutyScanWebhookResult> {
        verifyWebhookAuthHeader(
            params.authorizationHeader,
            params.webhookSecretHeader,
            this.config.webhookSecret
        );

        if (
            typeof params.payload !== "object" ||
            params.payload === null ||
            Array.isArray(params.payload)
        ) {
            throw new BadRequest("Invalid GuardDuty event payload", "INVALID_SCAN_EVENT");
        }

        const event = params.payload as Record<string, unknown>;
        const source = typeof event.source === "string" ? event.source : "";
        const detailType =
            typeof event["detail-type"] === "string" ? event["detail-type"] : "";
        const account = typeof event.account === "string" ? event.account : "";
        const region = typeof event.region === "string" ? event.region : "";
        const eventId = typeof event.id === "string" ? event.id.trim() : "";
        const eventTimeRaw = typeof event.time === "string" ? event.time : "";

        if (source !== "aws.guardduty") {
            throw new BadRequest("Untrusted event source", "INVALID_SCAN_EVENT");
        }

        if (
            detailType !== "GuardDuty Malware Protection Object Scan Result" &&
            detailType !== "GuardDuty Malware Protection S3 Object Scan Result"
        ) {
            throw new BadRequest("Unsupported GuardDuty event type", "INVALID_SCAN_EVENT");
        }

        if (
            this.config.expectedAwsAccountId &&
            account !== this.config.expectedAwsAccountId
        ) {
            throw new BadRequest(
                "AWS account mismatch in GuardDuty scan event",
                "INVALID_SCAN_EVENT"
            );
        }

        if (region && region !== this.config.expectedRegion) {
            throw new BadRequest(
                "AWS region mismatch in GuardDuty scan event",
                "INVALID_SCAN_EVENT"
            );
        }

        const scannedAt = new Date(eventTimeRaw);
        if (!eventId || Number.isNaN(scannedAt.getTime())) {
            throw new BadRequest(
                "Valid event id and timestamp are required",
                "INVALID_SCAN_EVENT"
            );
        }

        const detail =
            typeof event.detail === "object" && event.detail !== null
                ? (event.detail as Record<string, unknown>)
                : null;
        if (!detail || detail.resourceType !== "S3_OBJECT") {
            throw new BadRequest(
                "Missing S3_OBJECT detail payload",
                "INVALID_SCAN_EVENT"
            );
        }

        const s3ObjectDetails =
            typeof detail.s3ObjectDetails === "object" &&
            detail.s3ObjectDetails !== null
                ? (detail.s3ObjectDetails as Record<string, unknown>)
                : null;
        const scanResultDetails =
            typeof detail.scanResultDetails === "object" &&
            detail.scanResultDetails !== null
                ? (detail.scanResultDetails as Record<string, unknown>)
                : null;

        if (!s3ObjectDetails || !scanResultDetails) {
            throw new BadRequest(
                "Malformed GuardDuty object or scan result details",
                "INVALID_SCAN_EVENT"
            );
        }

        const bucketName =
            typeof s3ObjectDetails.bucketName === "string"
                ? s3ObjectDetails.bucketName.trim()
                : "";
        if (bucketName !== this.config.expectedBucketName) {
            throw new BadRequest(
                "Bucket mismatch in GuardDuty scan event",
                "INVALID_SCAN_EVENT"
            );
        }

        const rawKey =
            typeof s3ObjectDetails.objectKey === "string"
                ? s3ObjectDetails.objectKey.trim()
                : "";
        const objectKey = decodeURIComponent(rawKey);
        if (!objectKey.startsWith("admin-applications/")) {
            return {
                processed: false,
                ignoredReason: "UNRELATED_OBJECT_PREFIX",
            };
        }

        const existingDoc =
            await this.documentRepository.findByStorageKey(objectKey);
        if (!existingDoc || !existingDoc.id) {
            return {
                processed: false,
                ignoredReason: "DOCUMENT_NOT_FOUND",
            };
        }

        const eventVersionId =
            typeof s3ObjectDetails.versionId === "string" &&
            s3ObjectDetails.versionId.trim()
                ? s3ObjectDetails.versionId.trim()
                : undefined;
        const eventETag = normalizeETag(s3ObjectDetails.eTag);

        if (existingDoc.objectVersionId) {
            if (!eventVersionId || eventVersionId !== existingDoc.objectVersionId) {
                throw new AppError(
                    "Scan event object version does not match current document version",
                    HttpStatusCode.CONFILCT,
                    "OBJECT_VERSION_MISMATCH"
                );
            }
        }

        if (existingDoc.objectETag && eventETag && eventETag !== existingDoc.objectETag) {
            throw new AppError(
                "Scan event ETag does not match current document object",
                HttpStatusCode.CONFILCT,
                "OBJECT_ETAG_MISMATCH"
            );
        }

        if (existingDoc.scanReference === eventId) {
            return {
                processed: false,
                duplicate: true,
                documentId: existingDoc.id,
                scanStatus: existingDoc.scanStatus,
            };
        }

        const mapped = mapGuardDutyResultStatus(
            detail.scanStatus,
            scanResultDetails.scanResultStatus
        );

        const updated = await this.documentRepository.recordScanResult({
            documentId: existingDoc.id,
            scanStatus: mapped.status,
            scanProvider: "guardduty",
            scanReference: eventId,
            scannedAt,
            ...(mapped.failureReason
                ? { scanFailureReason: mapped.failureReason }
                : {}),
            ...(existingDoc.objectVersionId
                ? { expectedObjectVersionId: existingDoc.objectVersionId }
                : {}),
            ...(existingDoc.objectETag
                ? { expectedObjectETag: existingDoc.objectETag }
                : {}),
        });

        if (!updated) {
            return {
                processed: false,
                ignoredReason: "STALE_OR_TERMINAL_SCAN_STATE",
                documentId: existingDoc.id,
                scanStatus: existingDoc.scanStatus,
            };
        }

        return {
            processed: true,
            documentId: updated.id as string,
            scanStatus: updated.scanStatus,
        };
    }
}
