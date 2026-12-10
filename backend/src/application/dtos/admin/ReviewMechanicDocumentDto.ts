export type MechanicDocumentReviewDecision = "verified" | "approved" | "rejected";

export interface ReviewMechanicDocumentDto {
    decision: MechanicDocumentReviewDecision;
    rejectionReason?: string;
}

