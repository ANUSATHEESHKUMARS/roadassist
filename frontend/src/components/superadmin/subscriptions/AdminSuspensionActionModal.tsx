import React, { useState } from "react";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import { Label } from "@/components/ui/label";
import type { SuperAdminAdminListItem } from "@/types/superAdminSubscription";
import {
    ADMIN_ACTION_REASON_MAX_LENGTH,
    ADMIN_ACTION_REASON_MIN_LENGTH,
    validateAdminSuspensionReasonInput,
} from "@/utils/adminApplicationFormat";

export type AdminSuspensionModalMode = "suspend" | "restore" | null;

interface AdminSuspensionActionModalProps {
    target: SuperAdminAdminListItem | null;
    mode: AdminSuspensionModalMode;
    loading: boolean;
    onCancel: () => void;
    onConfirm: (reason: string) => Promise<void>;
}

const InnerModal: React.FC<{
    target: SuperAdminAdminListItem;
    mode: Exclude<AdminSuspensionModalMode, null>;
    loading: boolean;
    onCancel: () => void;
    onConfirm: (reason: string) => Promise<void>;
}> = ({ target, mode, loading, onCancel, onConfirm }) => {
    const [reason, setReason] = useState("");
    const [validationError, setValidationError] = useState<string | null>(null);

    const isSuspend = mode === "suspend";
    const trimmedLength = reason.trim().length;

    const handleSubmit = () => {
        const error = validateAdminSuspensionReasonInput(reason, mode);
        if (error) {
            setValidationError(error);
            return;
        }
        setValidationError(null);
        void onConfirm(reason.trim());
    };

    return (
        <ConfirmActionModal
            title={
                isSuspend
                    ? "Suspend Admin Access?"
                    : "Restore Admin Access?"
            }
            message={
                isSuspend
                    ? `Suspending ${target.fullName} (${target.email}) blocks Admin dashboard access and revokes active Admin monitoring sockets immediately. If activeRole is currently admin, it safely falls back to an assigned non-admin role. Account block status, roles, bookings, wallets, and subscription dates remain unchanged.`
                    : `Restoring Admin access for ${target.fullName} (${target.email}) lifts Admin suspension only. Account block status, subscription expiry validity, and current activeRole will not be altered automatically.`
            }
            confirmLabel={
                isSuspend ? "Confirm Suspend Admin" : "Confirm Restore Admin"
            }
            loading={loading}
            onCancel={onCancel}
            onConfirm={handleSubmit}
        >
            <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                    <Label
                        htmlFor="admin-suspension-reason"
                        className="text-xs text-muted-foreground"
                    >
                        {isSuspend ? "Suspension Reason" : "Restoration Reason"}
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                        {trimmedLength}/{ADMIN_ACTION_REASON_MAX_LENGTH}
                    </span>
                </div>
                <textarea
                    id="admin-suspension-reason"
                    rows={3}
                    maxLength={ADMIN_ACTION_REASON_MAX_LENGTH}
                    disabled={loading}
                    placeholder={
                        isSuspend
                            ? `Provide a clear reason (min ${ADMIN_ACTION_REASON_MIN_LENGTH} characters)...`
                            : `Provide restoration notes (min ${ADMIN_ACTION_REASON_MIN_LENGTH} characters)...`
                    }
                    value={reason}
                    onChange={(e) => {
                        setReason(e.target.value);
                        if (validationError) setValidationError(null);
                    }}
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-50"
                />
                {validationError && (
                    <p className="text-xs text-destructive">{validationError}</p>
                )}
            </div>
        </ConfirmActionModal>
    );
};

export const AdminSuspensionActionModal: React.FC<
    AdminSuspensionActionModalProps
> = ({ target, mode, loading, onCancel, onConfirm }) => {
    if (!target || !mode) {
        return null;
    }

    return (
        <InnerModal
            key={`${target.userId}-${mode}`}
            target={target}
            mode={mode}
            loading={loading}
            onCancel={onCancel}
            onConfirm={onConfirm}
        />
    );
};

