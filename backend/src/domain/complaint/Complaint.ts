import type {
    ComplaintAuditEntry,
    ComplaintCategory,
    ComplaintEvidenceAttachment,
    ComplaintServiceType,
    ComplaintStatus,
    DisciplinaryAction,
} from "./ComplaintTypes.js";

export interface ComplaintProps {
    id?: string;
    complaintRef?: string;
    customerId: string;
    mechanicId: string;
    originalServiceId: string;
    serviceType: ComplaintServiceType;
    category: ComplaintCategory;
    description: string;
    evidenceAttachments?: ComplaintEvidenceAttachment[];
    status: ComplaintStatus;

    assignedAdminId?: string;
    claimedAt?: Date;
    responseRequestedAt?: Date;
    responseRequestedBy?: string;
    responseRequestNote?: string;

    mechanicResponse?: string;
    mechanicResponseEvidence?: ComplaintEvidenceAttachment[];
    mechanicRespondedAt?: Date;

    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
    investigationDecisionReason?: string;
    reviewingAdminId?: string;
    reviewedAt?: Date;

    investigationHistory?: ComplaintAuditEntry[];

    createdAt?: Date;
    updatedAt?: Date;
}

export class Complaint {
    constructor(private readonly props: ComplaintProps) {
        if (!props.customerId.trim()) {
            throw new Error("Customer ID is required for a complaint");
        }
        if (!props.mechanicId.trim()) {
            throw new Error("Mechanic ID is required for a complaint");
        }
        if (!props.originalServiceId.trim()) {
            throw new Error("Original service ID is required for a complaint");
        }
        if (!props.description.trim()) {
            throw new Error("Complaint description cannot be empty");
        }
    }

    get id(): string | undefined {
        return this.props.id;
    }

    get complaintRef(): string | undefined {
        return this.props.complaintRef;
    }

    get customerId(): string {
        return this.props.customerId;
    }

    get mechanicId(): string {
        return this.props.mechanicId;
    }

    get originalServiceId(): string {
        return this.props.originalServiceId;
    }

    get serviceType(): ComplaintServiceType {
        return this.props.serviceType;
    }

    get category(): ComplaintCategory {
        return this.props.category;
    }

    get description(): string {
        return this.props.description;
    }

    get evidenceAttachments(): ComplaintEvidenceAttachment[] {
        return (this.props.evidenceAttachments ?? []).map((item) => ({ ...item }));
    }

    get status(): ComplaintStatus {
        return this.props.status;
    }

    get assignedAdminId(): string | undefined {
        return this.props.assignedAdminId;
    }

    get claimedAt(): Date | undefined {
        return this.props.claimedAt;
    }

    get responseRequestedAt(): Date | undefined {
        return this.props.responseRequestedAt;
    }

    get responseRequestedBy(): string | undefined {
        return this.props.responseRequestedBy;
    }

    get responseRequestNote(): string | undefined {
        return this.props.responseRequestNote;
    }

    get mechanicResponse(): string | undefined {
        return this.props.mechanicResponse;
    }

    get mechanicResponseEvidence(): ComplaintEvidenceAttachment[] {
        return (this.props.mechanicResponseEvidence ?? []).map((item) => ({
            ...item,
        }));
    }

    get mechanicRespondedAt(): Date | undefined {
        return this.props.mechanicRespondedAt;
    }

    get disciplinaryAction(): DisciplinaryAction | undefined {
        return this.props.disciplinaryAction;
    }

    get violationNumber(): number | undefined {
        return this.props.violationNumber;
    }

    get suspensionStartedAt(): Date | undefined {
        return this.props.suspensionStartedAt;
    }

    get suspensionEndsAt(): Date | undefined {
        return this.props.suspensionEndsAt;
    }

    get investigationDecisionReason(): string | undefined {
        return this.props.investigationDecisionReason;
    }

    get reviewingAdminId(): string | undefined {
        return this.props.reviewingAdminId;
    }

    get reviewedAt(): Date | undefined {
        return this.props.reviewedAt;
    }

    get investigationHistory(): ComplaintAuditEntry[] {
        return (this.props.investigationHistory ?? []).map((entry) => ({
            ...entry,
        }));
    }

    get createdAt(): Date | undefined {
        return this.props.createdAt;
    }

    get updatedAt(): Date | undefined {
        return this.props.updatedAt;
    }

    isResolved(): boolean {
        return (
            this.props.status === "substantiated" ||
            this.props.status === "dismissed"
        );
    }

    static create(props: ComplaintProps): Complaint {
        return new Complaint(props);
    }
}

