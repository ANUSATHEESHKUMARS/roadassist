import type { MechanicApplication } from "../../../domain/User/entities/MechanicApplication.js";
import type { ReviewMechanicDocumentDto } from "../../dtos/admin/ReviewMechanicDocumentDto.js";

export interface IReviewMechanicDocumentUseCase {
    execute(
        applicationId: string,
        documentType: string,
        adminId: string,
        dto: ReviewMechanicDocumentDto
    ): Promise<MechanicApplication>;
}

