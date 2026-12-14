import React from "react";
import { AlertTriangle, Calendar, Zap } from "lucide-react";
import type { EmergencyPaymentStatus, EmergencyRequestStatus } from "@/types/emergencyRequest";
import type { BookingStatus, PaymentStatus } from "@/types/user/scheduledBooking";
import {
    BOOKING_STATUS_STYLES,
    PAYMENT_STATUS_STYLES,
} from "@/utils/scheduledBookingFormat";

const EMERGENCY_STATUS_STYLES: Record<
    EmergencyRequestStatus,
    { label: string; badgeClass: string }
> = {
    pending: {
        label: "Pending",
        badgeClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    searching: {
        label: "Searching Mechanic",
        badgeClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    assigned: {
        label: "Assigned",
        badgeClass: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
    on_the_way: {
        label: "On The Way",
        badgeClass: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    },
    arrived: {
        label: "Arrived",
        badgeClass: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    },
    completed: {
        label: "Completed",
        badgeClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    cancelled: {
        label: "Cancelled",
        badgeClass: "bg-muted text-muted-foreground border-border",
    },
};

export const AdminJobTypeBadge: React.FC<{ jobType: "emergency" | "scheduled" }> = ({
    jobType,
}) => {
    if (jobType === "emergency") {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-400">
                <Zap className="size-3" />
                Emergency
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-400">
            <Calendar className="size-3" />
            Scheduled
        </span>
    );
};

export const AdminJobStatusBadge: React.FC<{
    jobType: "emergency" | "scheduled";
    status: EmergencyRequestStatus | BookingStatus;
}> = ({ jobType, status }) => {
    const config =
        jobType === "emergency"
            ? EMERGENCY_STATUS_STYLES[status as EmergencyRequestStatus]
            : BOOKING_STATUS_STYLES[status as BookingStatus];

    const fallback = {
        label: status.replace(/_/g, " "),
        badgeClass: "bg-muted text-muted-foreground border-border",
    };

    const resolved = config ?? fallback;

    return (
        <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${resolved.badgeClass}`}
        >
            {resolved.label}
        </span>
    );
};

export const AdminJobPaymentBadge: React.FC<{
    paymentStatus?: EmergencyPaymentStatus | PaymentStatus | "unpaid";
}> = ({ paymentStatus = "unpaid" }) => {
    if (paymentStatus === "unpaid") {
        return (
            <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                Unpaid
            </span>
        );
    }

    if (paymentStatus === "processing") {
        return (
            <span className="inline-flex items-center rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                Processing
            </span>
        );
    }

    if (paymentStatus === "requires_reconciliation") {
        return (
            <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                Needs Reconciliation
            </span>
        );
    }

    const mapped = PAYMENT_STATUS_STYLES[paymentStatus as PaymentStatus] ?? {
        label: paymentStatus.replace(/_/g, " "),
        badgeClass: "bg-muted text-muted-foreground border-border",
    };

    return (
        <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${mapped.badgeClass}`}
        >
            {mapped.label}
        </span>
    );
};

export const AdminAttentionBadge: React.FC<{ reason?: string }> = ({
    reason,
}) => (
    <span
        title={reason ?? "Attention required"}
        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400"
    >
        <AlertTriangle className="size-3" />
        Attention
    </span>
);

