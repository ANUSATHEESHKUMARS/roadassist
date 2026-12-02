export type BookingType = "emergency" | "scheduled";

export type BookingSlot =
    | "morning"
    | "afternoon"
    | "full_day";

export type BookingStatus =
    | "pending"
    | "pending_payment"
    | "accepted"
    | "rejected"
    | "confirmed"
    | "in_progress"
    | "completed"
    | "cancelled"
    | "expired";

export type PaymentStatus =
    | "created"
    | "pending"
    | "paid"
    | "failed"
    | "refund_requested"
    | "refund_pending"
    | "refunded";

export type AllocationStatus =
    | "pending"
    | "allocated"
    | "reversed";

/**
 * Tracks wallet settlement progress independently of PaymentAllocation.status:
 * - pending: Allocation recorded on payment capture; pending wallet credits not yet posted.
 * - pending_wallet_credited: Pending ₹700 Mechanic + ₹40 Admin Pool + ₹60 Platform Revenue tracking posted.
 * - processing: Booking completion / settlement claimed the allocation inside a transaction.
 * - settled: Booking completed; earnings released to available balances and ledger committed.
 * - failed: Wallet settlement failed and awaits idempotent recovery/reconciliation.
 * - reversed: Allocation & credited wallet balances were reversed by an approved refund policy.
 */
export type AllocationSettlementStatus =
    | "pending"
    | "pending_wallet_credited"
    | "processing"
    | "settled"
    | "failed"
    | "reversed";
