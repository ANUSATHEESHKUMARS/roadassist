import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { Complaint } from "../complaint/Complaint.js";
import type {
    ComplaintAuditEntry,
    ComplaintCategory,
    ComplaintEvidenceAttachment,
    ComplaintServiceType,
    ComplaintStatus,
    DisciplinaryAction,
} from "../complaint/ComplaintTypes.js";

export interface ComplaintListPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface CustomerComplaintFilter {
    customerId: string;
    status?: ComplaintStatus;
    serviceType?: ComplaintServiceType;
    page: number;
    limit: number;
}

export interface MechanicComplaintFilter {
    mechanicId: string;
    status?: ComplaintStatus;
    page: number;
    limit: number;
}

export interface AdminComplaintFilter {
    status?: ComplaintStatus;
    category?: ComplaintCategory;
    serviceType?: ComplaintServiceType;
    assignedAdminId?: string;
    unassignedOnly?: boolean;
    mechanicId?: string;
    search?: string;
    fromDate?: Date;
    toDate?: Date;
    page: number;
    limit: number;
}

export interface AdminComplaintStats {
    total: number;
    pending: number;
    underReview: number;
    awaitingMechanicResponse: number;
    substantiated: number;
    dismissed: number;
}

export interface ClaimComplaintParams {
    complaintId: string;
    adminId: string;
    now: Date;
    auditEntry: ComplaintAuditEntry;
    expectedAssignedAdminId?: string;
}

export interface RequestMechanicResponseParams {
    complaintId: string;
    adminId: string;
    note?: string;
    now: Date;
    auditEntry: ComplaintAuditEntry;
    reassignmentAuditEntry?: ComplaintAuditEntry;
}

export interface SubmitMechanicResponseParams {
    complaintId: string;
    mechanicId: string;
    responseText: string;
    evidenceAttachments: ComplaintEvidenceAttachment[];
    now: Date;
    auditEntry: ComplaintAuditEntry;
}

export interface ResolveComplaintPersistenceParams {
    complaintId: string;
    decision: "substantiated" | "dismissed";
    reviewingAdminId: string;
    reason: string;
    now: Date;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
    auditEntries: ComplaintAuditEntry[];
}

export interface IComplaintRepository {
    create(
        complaint: Complaint,
        transaction?: ITransactionContext
    ): Promise<Complaint>;

    findById(
        complaintId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint | null>;

    findOpenByServiceAndMechanic(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint | null>;

    findSubstantiatedByServiceAndMechanic(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint | null>;

    findLatestByServiceAndCustomer(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        customerId: string
    ): Promise<Complaint | null>;

    findByCustomer(filter: CustomerComplaintFilter): Promise<{
        items: Complaint[];
        pagination: ComplaintListPagination;
    }>;

    findByMechanic(filter: MechanicComplaintFilter): Promise<{
        items: Complaint[];
        pagination: ComplaintListPagination;
    }>;

    findVerifiedViolationsByMechanic(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint[]>;

    findForAdmin(filter: AdminComplaintFilter): Promise<{
        items: Complaint[];
        pagination: ComplaintListPagination;
    }>;

    getAdminStats(): Promise<AdminComplaintStats>;

    claimForInvestigation(
        params: ClaimComplaintParams
    ): Promise<Complaint | null>;

    requestMechanicResponse(
        params: RequestMechanicResponseParams
    ): Promise<Complaint | null>;

    submitMechanicResponse(
        params: SubmitMechanicResponseParams
    ): Promise<Complaint | null>;

    resolveComplaintAtomic(
        params: ResolveComplaintPersistenceParams,
        transaction?: ITransactionContext
    ): Promise<Complaint | null>;
}

