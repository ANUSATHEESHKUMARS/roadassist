export type AdminEmergencyStatus =
  | "pending"
  | "searching"
  | "assigned"
  | "on_the_way"
  | "arrived"
  | "cancelled"
  | "completed";

export type AdminBookingStatus =
  | "pending"
  | "pending_payment"
  | "accepted"
  | "rejected"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "expired";

export type AdminBookingSlot = "morning" | "afternoon" | "full_day";

export type AdminApplicationStatus =
  | "incomplete"
  | "pending"
  | "under_review"
  | "changes_requested"
  | "approved"
  | "rejected";

export type AdminComplaintStatus =
  | "pending"
  | "under_review"
  | "awaiting_mechanic_response"
  | "substantiated"
  | "dismissed";

export interface AdminDashboardSummary {
  totalCustomers: number;
  activeCustomers: number;
  approvedMechanics: number;
  onlineMechanics: number;
  activeEmergencies: number;
  todaysScheduledBookings: number;
  pendingApplications: number;
  pendingComplaints: number;
}

export interface AdminServiceActivityPoint {
  monthKey: string;
  label: string;
  scheduledBookings: number;
  emergencyRequests: number;
}

export interface AdminMechanicStatusSlice {
  key:
    | "onlineAvailable"
    | "busy"
    | "offline"
    | "suspended"
    | "permanentlyBanned";
  label: string;
  count: number;
}

export interface AdminMechanicOverview {
  approvedMechanics: number;
  onlineAvailable: number;
  offline: number;
  busy: number;
  suspended: number;
  permanentlyBanned: number;
  staleOnlineIgnoredCount: number;
  locationFreshnessMinutes: number;
  distribution: AdminMechanicStatusSlice[];
}

export interface AdminEmergencyOverview {
  total: number;
  searching: number;
  pending: number;
  assigned: number;
  onTheWay: number;
  arrived: number;
  completed: number;
  cancelled: number;
  active: number;
  unassignedAttentionCount: number;
  unassignedThresholdMinutes: number;
  statusBreakdown: Record<AdminEmergencyStatus, number>;
}

export interface AdminScheduledBookingOverview {
  todayConfirmed: number;
  upcomingConfirmed: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  overdueAttentionCount: number;
  statusBreakdown: Partial<Record<AdminBookingStatus, number>>;
}

export interface AdminApplicationOverview {
  pending: number;
  underReview: number;
  changesRequested: number;
  approved: number;
  rejected: number;
  totalSubmitted: number;
}

export interface AdminComplaintOverview {
  total: number;
  pending: number;
  underReview: number;
  awaitingMechanicResponse: number;
  substantiated: number;
  dismissed: number;
  recentlyResolved: number;
}

export interface AdminWalletOverview {
  ownerKey: string;
  currency: "INR";
  availableBalancePaise: number;
  pendingBalancePaise: number;
  totalServiceEarningsPaise: number;
  currentMonthEarningsPaise: number;
  emergencyCommissionPercent: number;
}

export interface AdminEarningsPoint {
  monthKey: string;
  label: string;
  scheduledCommissionPaise: number;
  emergencyCommissionPaise: number;
  totalCommissionPaise: number;
}

export interface AdminSubscriptionOverview {
  status: "active" | "expired" | "grandfathered" | "suspended" | "none";
  planName?: string;
  startsAt?: string;
  expiresAt?: string;
  remainingDays: number;
  isGrandfatheredAdmin: boolean;
  adminSuspended: boolean;
  canAccessAdmin: boolean;
  canRenew: boolean;
}

export type AdminRecentActivityType =
  | "mechanic_application"
  | "emergency_request"
  | "scheduled_booking"
  | "customer_complaint";

export interface AdminRecentActivityItem {
  id: string;
  type: AdminRecentActivityType;
  title: string;
  subtitle: string;
  statusLabel: string;
  statusKey:
    | AdminApplicationStatus
    | AdminEmergencyStatus
    | AdminBookingStatus
    | AdminComplaintStatus;
  occurredAt: string;
  navigationPath: string;
  metadata?: {
    serviceType?: "emergency" | "scheduled";
    scheduledDateDayKey?: string;
    slot?: AdminBookingSlot;
  };
}

export type AdminAttentionSeverity = "high" | "medium" | "info";

export interface AdminAttentionItem {
  id: string;
  title: string;
  description: string;
  count: number;
  severity: AdminAttentionSeverity;
  actionLabel: string;
  navigationPath: string;
  isMonitoringOnly: boolean;
}

export interface AdminDashboardData {
  summary: AdminDashboardSummary;
  serviceActivity: AdminServiceActivityPoint[];
  mechanicOverview: AdminMechanicOverview;
  emergencyOverview: AdminEmergencyOverview;
  scheduledBookingOverview: AdminScheduledBookingOverview;
  applicationOverview: AdminApplicationOverview;
  complaintOverview?: AdminComplaintOverview;
  walletOverview: AdminWalletOverview;
  earningsHistory: AdminEarningsPoint[];
  subscriptionOverview: AdminSubscriptionOverview;
  recentActivity: AdminRecentActivityItem[];
  requiresAttention: AdminAttentionItem[];
  generatedAt: string;
}

