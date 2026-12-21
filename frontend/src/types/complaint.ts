export type ComplaintServiceType = "emergency" | "scheduled";

export type ComplaintCategory =
    | "fraud"
    | "overcharging"
    | "fake_parts"
    | "vehicle_damage"
    | "incomplete_service"
    | "misconduct"
    | "safety_concern"
    | "payment_dispute"
    | "service_abandonment"
    | "other";

export type ComplaintStatus =
    | "pending"
    | "under_review"
    | "awaiting_mechanic_response"
    | "substantiated"
    | "dismissed";

export type DisciplinaryAction =
    | "first_warning"
    | "final_warning"
    | "suspension"
    | "permanent_ban";

export type MechanicOperationalStatus = "active" | "suspended" | "banned";

export type ComplaintDecision = "substantiated" | "dismissed";

export interface ComplaintEvidenceInput {
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
}

export interface UploadedComplaintEvidenceItem extends ComplaintEvidenceInput {
    uploadedByRole: "customer" | "mechanic";
    uploadedAt: string;
}

export interface ComplaintEvidenceView extends UploadedComplaintEvidenceItem {
    signedUrl: string | null;
}

export interface ComplaintPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface CreateComplaintPayload {
    serviceId: string;
    serviceType: ComplaintServiceType;
    category: ComplaintCategory;
    description: string;
    evidenceAttachments?: ComplaintEvidenceInput[];
}

export interface CustomerComplaintSummary {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    mechanicId: string;
    mechanicName: string;
    category: ComplaintCategory;
    status: ComplaintStatus;
    description: string;
    disciplinaryAction?: DisciplinaryAction;
    investigationDecisionReason?: string;
    reviewedAt?: string;
    createdAt: string;
    updatedAt: string;
}

export interface CustomerComplaintDetail extends CustomerComplaintSummary {
    evidenceAttachments: ComplaintEvidenceView[];
    responseRequestNote?: string;
    mechanicResponse?: string;
    mechanicRespondedAt?: string;
    suspensionStartedAt?: string;
    suspensionEndsAt?: string;
}

export interface MechanicComplaintSummary {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    category: ComplaintCategory;
    status: ComplaintStatus;
    description: string;
    responseRequestNote?: string;
    responseRequestedAt?: string;
    hasResponded: boolean;
    mechanicRespondedAt?: string;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: string;
    suspensionEndsAt?: string;
    investigationDecisionReason?: string;
    reviewedAt?: string;
    createdAt: string;
}

export interface MechanicComplaintDetail extends MechanicComplaintSummary {
    evidenceAttachments: ComplaintEvidenceView[];
    mechanicResponse?: string;
    mechanicResponseEvidence: ComplaintEvidenceView[];
    canRespond: boolean;
}

export interface MechanicViolationRecord {
    id: string;
    complaintRef: string;
    category: ComplaintCategory;
    serviceType: ComplaintServiceType;
    violationNumber: number;
    disciplinaryAction: DisciplinaryAction;
    reason?: string;
    reviewedAt?: string;
    suspensionStartedAt?: string;
    suspensionEndsAt?: string;
}

export interface MechanicDisciplinaryStatus {
    effectiveOperationalStatus: MechanicOperationalStatus;
    storedOperationalStatus: MechanicOperationalStatus;
    violationCount: number;
    suspensionExpired: boolean;
    suspendedAt?: string;
    suspendedUntil?: string;
    remainingSuspensionMs?: number;
    bannedAt?: string;
    disciplinaryReason?: string;
    disciplinaryUpdatedAt?: string;
    latestViolationRef?: string;
    latestAction?: DisciplinaryAction;
    violations: MechanicViolationRecord[];
}

export interface AdminComplaintListItem {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    customerId: string;
    customerName: string;
    mechanicId: string;
    mechanicName: string;
    category: ComplaintCategory;
    status: ComplaintStatus;
    assignedAdminId?: string;
    assignedAdminName?: string;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    createdAt: string;
    updatedAt: string;
}

export interface AdminComplaintStats {
    total: number;
    pending: number;
    underReview: number;
    awaitingMechanicResponse: number;
    substantiated: number;
    dismissed: number;
}

export interface AdminComplaintListResponse {
    items: AdminComplaintListItem[];
    stats: AdminComplaintStats;
    pagination: ComplaintPagination;
}

export interface AdminComplaintDetail {
    id: string;
    complaintRef: string;
    serviceType: ComplaintServiceType;
    originalServiceId: string;
    category: ComplaintCategory;
    description: string;
    status: ComplaintStatus;
    assignedAdminId?: string;
    assignedAdminName?: string;
    claimedAt?: string;
    responseRequestedAt?: string;
    responseRequestNote?: string;
    mechanicResponse?: string;
    mechanicRespondedAt?: string;
    disciplinaryAction?: DisciplinaryAction;
    violationNumber?: number;
    suspensionStartedAt?: string;
    suspensionEndsAt?: string;
    investigationDecisionReason?: string;
    reviewingAdminId?: string;
    reviewingAdminName?: string;
    reviewedAt?: string;
    createdAt: string;
    updatedAt: string;
    customer: {
        id: string;
        fullName: string;
        email: string;
        phoneNumber?: string;
    };
    mechanic: {
        id: string;
        fullName: string;
        email: string;
        phoneNumber?: string;
        applicationStatus: string;
        effectiveOperationalStatus: MechanicOperationalStatus;
        storedOperationalStatus: MechanicOperationalStatus;
        violationCount: number;
        suspendedAt?: string;
        suspendedUntil?: string;
        bannedAt?: string;
        disciplinaryReason?: string;
    };
    serviceDetails: {
        titleOrServiceType: string;
        status: string;
        address?: string;
        scheduledDate?: string;
        slot?: string;
        createdAt?: string;
    } | null;
    paymentSummary: {
        status: string;
        amount: number;
        currency: string;
        paidAt?: string;
        razorpayOrderId?: string;
    } | null;
    recommendedAction: {
        nextViolationNumber: number;
        action: DisciplinaryAction;
        consequenceDescription: string;
    };
    previousViolations: MechanicViolationRecord[];
    customerEvidence: ComplaintEvidenceView[];
    mechanicEvidence: ComplaintEvidenceView[];
    investigationHistory: Array<{
        action: string;
        actorId: string;
        actorName?: string;
        actorRole: string;
        note?: string;
        timestamp: string;
    }>;
}

export interface ResolveComplaintResponse {
    complaint: AdminComplaintDetail;
    committedAction?: DisciplinaryAction;
    committedViolationNumber?: number;
    mechanicOperationalStatus: MechanicOperationalStatus;
}

export const COMPLAINT_CATEGORY_OPTIONS: ReadonlyArray<{
    value: ComplaintCategory;
    label: string;
}> = [
    { value: "overcharging", label: "Overcharging / Pricing Issue" },
    { value: "fraud", label: "Fraud / Scam" },
    { value: "fake_parts", label: "Counterfeit / Substandard Parts" },
    { value: "vehicle_damage", label: "Vehicle Damage" },
    { value: "incomplete_service", label: "Incomplete Service" },
    { value: "misconduct", label: "Misconduct / Unprofessional Behavior" },
    { value: "safety_concern", label: "Safety Concern" },
    { value: "payment_dispute", label: "Payment Dispute" },
    { value: "service_abandonment", label: "Service Abandonment / No Show" },
    { value: "other", label: "Other Service Issue" },
];

export const COMPLAINT_CATEGORY_LABELS: Record<ComplaintCategory, string> =
    COMPLAINT_CATEGORY_OPTIONS.reduce(
        (acc, item) => {
            acc[item.value] = item.label;
            return acc;
        },
        {} as Record<ComplaintCategory, string>
    );

export const COMPLAINT_STATUS_META: Record<
    ComplaintStatus,
    { label: string; badgeClass: string }
> = {
    pending: {
        label: "Pending Review",
        badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    },
    under_review: {
        label: "Under Review",
        badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-400",
    },
    awaiting_mechanic_response: {
        label: "Awaiting Mechanic Response",
        badgeClass: "border-purple-500/30 bg-purple-500/10 text-purple-400",
    },
    substantiated: {
        label: "Substantiated",
        badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    },
    dismissed: {
        label: "Dismissed",
        badgeClass: "border-border bg-muted text-muted-foreground",
    },
};

export const DISCIPLINARY_ACTION_LABELS: Record<DisciplinaryAction, string> = {
    first_warning: "First Warning",
    final_warning: "Final Warning",
    suspension: "30-Day Suspension",
    permanent_ban: "Permanent Ban",
};

export const OPERATIONAL_STATUS_META: Record<
    MechanicOperationalStatus,
    { label: string; badgeClass: string }
> = {
    active: {
        label: "Active",
        badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    },
    suspended: {
        label: "Suspended (30 Days)",
        badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    },
    banned: {
        label: "Permanently Banned",
        badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    },
};

