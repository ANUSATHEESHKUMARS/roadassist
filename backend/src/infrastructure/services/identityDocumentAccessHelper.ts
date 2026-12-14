import type { IFileStorageService } from "../../application/contracts/IFileStorageService.js";
import type { IssuedIdentityDocumentAccess } from "../../application/contracts/IIdentityDocumentVerificationService.ts";
import type { AdminApplication } from "../../domain/adminApplication/AdminApplication.ts";
import type { AdminIdentityDocument } from "../../domain/adminApplication/AdminIdentityDocument.ts";
import { AppError } from "../../shared/errors/AppError.ts";

export function hasConfiguredPrivateS3Storage(
    env: Record<string, string | undefined> = process.env
): boolean {
    return Boolean(
        env.AWS_REGION?.trim() &&
            env.AWS_ACCESS_KEY_ID?.trim() &&
            env.AWS_SECRET_ACCESS_KEY?.trim() &&
            env.AWS_S3_BUCKET_NAME?.trim()
    );
}

export function hasValidAttachedDocumentLink(
    document: AdminIdentityDocument | null,
    application: AdminApplication
): boolean {
    if (!document || !document.id || !application.id) {
        return false;
    }

    if (document.uploadStatus !== "attached") {
        return false;
    }

    if (document.userId !== application.userId) {
        return false;
    }

    if (document.attachedApplicationId !== application.id) {
        return false;
    }

    if (document.id !== application.identityDocumentId) {
        return false;
    }

    return true;
}

export async function issueSignedAttachmentAccessForDocument(params: {
    document: AdminIdentityDocument;
    fileStorageService: IFileStorageService;
    expiresInSeconds: number;
    clock: () => Date;
    isStorageConfigured: () => boolean;
}): Promise<IssuedIdentityDocumentAccess> {
    if (
        !params.isStorageConfigured() ||
        !params.fileStorageService.getSignedAttachmentUrl
    ) {
        throw new AppError(
            "Secure attachment document delivery is not configured",
            503,
            "DOCUMENT_REVIEW_UNAVAILABLE"
        );
    }

    const accessUrl = await params.fileStorageService.getSignedAttachmentUrl({
        fileKey: params.document.storageKey,
        expiresInSeconds: params.expiresInSeconds,
        fileName: params.document.originalFileName,
        contentType: params.document.verifiedMimeType,
        ...(params.document.objectVersionId
            ? { versionId: params.document.objectVersionId }
            : {}),
    });

    const now = params.clock();
    const expiresAt = new Date(
        now.getTime() + params.expiresInSeconds * 1000
    );

    return {
        documentId: params.document.id as string,
        documentType: params.document.documentType,
        verifiedMimeType: params.document.verifiedMimeType,
        accessUrl,
        signedUrl: accessUrl,
        expiresInSeconds: params.expiresInSeconds,
        expiresAt,
        deliveryMode: "attachment",
    };
}
