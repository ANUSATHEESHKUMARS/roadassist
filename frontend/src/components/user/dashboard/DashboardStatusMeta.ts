import type {
  DashboardEmergencyStatus,
  EmergencyWorkflowStage,
} from "@/types/user/dashboard";

export const EMERGENCY_STATUS_META: Record<
  DashboardEmergencyStatus,
  { label: string; badgeClassName: string }
> = {
  pending: {
    label: "Pending",
    badgeClassName: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  },
  searching: {
    label: "Searching",
    badgeClassName: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  },
  assigned: {
    label: "Mechanic Assigned",
    badgeClassName: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  },
  on_the_way: {
    label: "On the Way",
    badgeClassName: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  },
  arrived: {
    label: "Mechanic Arrived",
    badgeClassName: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  },
  cancelled: {
    label: "Cancelled",
    badgeClassName: "bg-muted text-muted-foreground border-border",
  },
  completed: {
    label: "Completed",
    badgeClassName: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  },
};

export const EMERGENCY_WORKFLOW_STAGE_LABELS: Record<
  EmergencyWorkflowStage,
  string
> = {
  pending: "Request queued",
  searching: "Locating nearest available mechanic",
  assigned: "Mechanic accepted request",
  on_the_way: "Mechanic en route",
  arrived: "Mechanic arrived at scene",
  inspection_pending: "Awaiting vehicle inspection",
  inspection_in_progress: "Vehicle inspection in progress",
  inspection_completed: "Inspection completed",
  estimate_submitted: "Estimate awaiting your approval",
  estimate_approved: "Estimate approved — ready for payment",
  estimate_rejected: "Estimate rejected — awaiting revision",
  estimate_revised: "Revised estimate submitted",
  payment_pending: "Payment pending",
  payment_processing: "Verifying payment",
  payment_paid: "Payment settled — repair pending",
  repair_in_progress: "Repair in progress",
  repair_completed: "Repair completed",
};

