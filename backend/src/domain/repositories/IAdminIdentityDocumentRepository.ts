import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.ts";
import type {
    AdminIdentityScanStatus,
    AdminIdentityUploadStatus,
} from "../adminApplication/AdminApplicationStatus.ts";
import type { AdminIdentityDocument } from "../adminApplication/AdminIdentityDocument.ts";

export interface RecordIdentityDocumentScanParams {
    documentId: string;
    scanStatus: AdminIdentityScanStatus;
    scanProvider: string;
    scanReference: string;
    scannedAt: Date;
    scanFailureReason?: string;
    expectedObjectVersionId?: string;
    expectedObjectETag?: string;
}

export interface MarkIdentityVerifiedParams {
    documentId: string;
    applicationId: string;
    reviewerId: string;
    verifiedAt: Date;
    expectedObjectVersionId?: string;
    requireCleanScan?: boolean;
}

export interface ResetIdentityDocumentRescanParams {
    documentId: string;
    newObjectVersionId?: string;
    newObjectETag?: string;
}

export interface IAdminIdentityDocumentRepository {
    create(document: AdminIdentityDocument): Promise<AdminIdentityDocument>;

    findById(id: string): Promise<AdminIdentityDocument | null>;

    findByStorageKey(storageKey: string): Promise<AdminIdentityDocument | null>;

    findOwnedDocument(
        documentId: string,
        userId: string
    ): Promise<AdminIdentityDocument | null>;

    attachToApplication(
        documentId: string,
        userId: string,
        applicationId: string,
        transaction?: ITransactionContext
    ): Promise<AdminIdentityDocument | null>;

    updateUploadState(
        documentId: string,
        userId: string,
        uploadStatus: AdminIdentityUploadStatus
    ): Promise<AdminIdentityDocument | null>;

    countRecentUploadsByUser(userId: string, since: Date): Promise<number>;

    recordScanResult(
        params: RecordIdentityDocumentScanParams
    ): Promise<AdminIdentityDocument | null>;

    markIdentityVerified(
        params: MarkIdentityVerifiedParams
    ): Promise<AdminIdentityDocument | null>;

    resetForRescan(
        params: ResetIdentityDocumentRescanParams
    ): Promise<AdminIdentityDocument | null>;
}
