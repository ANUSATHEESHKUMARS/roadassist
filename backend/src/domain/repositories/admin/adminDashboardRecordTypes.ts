import type { ComplaintServiceType, ComplaintStatus } from "../../complaint/ComplaintTypes.js";
import type { EmergencyIssueCategory, EmergencyRequestStatus } from "../../User/entities/EmergencyRequest.js";
import type { MechanicApplicationStatus } from "../../User/entities/MechanicApplication.js";
import type { BookingSlot, BookingStatus } from "../../User/Types/BookingTypes.js";

export interface AdminDashboardRecentMechanicApplicationRecord {
    applicationId: string;
    userId: string;
    workshopName?: string;
    status: MechanicApplicationStatus;
    occurredAt: Date;
}

export interface AdminDashboardRecentEmergencyRecord {
    requestId: string;
    customerId: string;
    mechanicId?: string | null;
    issueTitle: string;
    issueCategory: EmergencyIssueCategory;
    status: EmergencyRequestStatus;
    occurredAt: Date;
}

export interface AdminDashboardRecentBookingRecord {
    bookingId: string;
    customerId: string;
    mechanicId: string;
    serviceType: string;
    scheduledDateDayKey?: string;
    slot: BookingSlot;
    status: BookingStatus;
    occurredAt: Date;
}

export interface AdminDashboardRecentComplaintRecord {
    complaintId: string;
    complaintRef: string;
    customerId: string;
    mechanicId: string;
    serviceType: ComplaintServiceType;
    status: ComplaintStatus;
    occurredAt: Date;
}

