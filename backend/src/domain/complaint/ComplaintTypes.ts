export const COMPLAINT_SERVICE_TYPES = ["emergency", "scheduled"] as const;
export type ComplaintServiceType = (typeof COMPLAINT_SERVICE_TYPES)[number];

export const COMPLAINT_CATEGORIES = [
    "fraud",
    "overcharging",
    "fake_parts",
    "vehicle_damage",
    "incomplete_service",
    "misconduct",
    "safety_concern",
    "payment_dispute",
    "service_abandonment",
    "other",
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_STATUSES = [
    "pending",
    "under_review",
    "awaiting_mechanic_response",
    "substantiated",
    "dismissed",
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const OPEN_COMPLAINT_STATUSES: readonly ComplaintStatus[] = [
    "pending",
    "under_review",
    "awaiting_mechanic_response",
];

export const RESOLVED_COMPLAINT_STATUSES: readonly ComplaintStatus[] = [
    "substantiated",
    "dismissed",
];

export const DISCIPLINARY_ACTIONS = [
    "first_warning",
    "final_warning",
    "suspension",
    "permanent_ban",
] as const;
export type DisciplinaryAction = (typeof DISCIPLINARY_ACTIONS)[number];

export const MECHANIC_OPERATIONAL_STATUSES = [
    "active",
    "suspended",
    "banned",
] as const;
export type MechanicOperationalStatus =
    (typeof MECHANIC_OPERATIONAL_STATUSES)[number];

export const COMPLAINT_DECISIONS = ["substantiated", "dismissed"] as const;
export type ComplaintDecision = (typeof COMPLAINT_DECISIONS)[number];

export interface ComplaintEvidenceAttachment {
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedByRole: "customer" | "mechanic";
    uploadedAt: Date;
}

export type ComplaintAuditAction =
    | "submitted"
    | "claimed"
    | "reassigned"
    | "response_requested"
    | "mechanic_responded"
    | "substantiated"
    | "dismissed";

export interface ComplaintAuditEntry {
    action: ComplaintAuditAction;
    actorId: string;
    actorRole: "user" | "mechanic" | "admin";
    note?: string;
    timestamp: Date;
}

