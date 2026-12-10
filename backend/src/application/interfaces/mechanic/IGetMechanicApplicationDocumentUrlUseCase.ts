import type { MechanicDocumentStatus } from "../../../domain/User/entities/MechanicApplication.js";

export interface MechanicApplicationDocumentViewDto {
    applicationId: string;
    documentType: string;
    originalName: string;
    mimeType: string;
    verificationStatus: MechanicDocumentStatus;
    rejectionReason?: string;
    reviewedBy?: string;
    reviewedAt?: Date;
    uploadedAt?: Date;
    previewSupported: boolean;
    url: string;
    expiresInSeconds: number;
}

export interface IGetMechanicApplicationDocumentUrlUseCase {
    executeForAdmin(
        applicationId: string,
        documentType: string
    ): Promise<MechanicApplicationDocumentViewDto>;

    executeForApplicant(
        userId: string,
        documentType: string
    ): Promise<MechanicApplicationDocumentViewDto>;
}

