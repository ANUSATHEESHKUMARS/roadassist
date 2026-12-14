import React, { useState } from "react";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import { Label } from "@/components/ui/label";
import {
    ADMIN_REJECTION_REASON_MAX_LENGTH,
    ADMIN_REJECTION_REASON_MIN_LENGTH,
    validateRejectionReasonInput,
} from "@/utils/adminApplicationFormat";

export type SuperAdminApplicationActionType = "approve" | "reject" | null;

export interface ApplicationReviewActionTarget {
    id: string;
    fullName: string;
    email: string;
    canApproveApplication: boolean;
    securityNotice?: string;
}

interface AdminApplicationReviewModalsProps {
    target: ApplicationReviewActionTarget | null;
    actionType: SuperAdminApplicationActionType;
    loading: boolean;
    backendError: string | null;
    onCancel: () => void;
    onConfirmApprove: () => Promise<void>;
    onConfirmReject: (reason: string) => Promise<void>;
}

const InnerReviewModal: React.FC<{
    target: ApplicationReviewActionTarget;
    actionType: Exclude<SuperAdminApplicationActionType, null>;
    loading: boolean;
    backendError: string | null;
    onCancel: () => void;
    onConfirmApprove: () => Promise<void>;
    onConfirmReject: (reason: string) => Promise<void>;
}> = ({
    target,
    actionType,
    loading,
    backendError,
    onCancel,
    onConfirmApprove,
    onConfirmReject,
}) => {
    const [reason, setReason] = useState("");
    const [validationError, setValidationError] = useState<string | null>(null);

    if (actionType === "approve") {
        const approveDisabled = !target.canApproveApplication;

        return (
            <ConfirmActionModal
                title="Approve Admin Application?"
                message="Approving this application allows the applicant to purchase an Admin subscription within 30 days. It does not grant Admin access immediately."
                confirmLabel="Confirm Approval"
                loading={loading}
                confirmDisabled={approveDisabled}
                onCancel={onCancel}
                onConfirm={() => {
                    if (approveDisabled || loading) return;
                    void onConfirmApprove();
                }}
            >
                <div className="space-y-3 text-xs">
                    <div className="rounded-lg border border-border bg-background/60 p-3 space-y-1">
                        <p className="text-muted-foreground">Applicant</p>
                        <p className="font-medium text-foreground">
                            {target.fullName} ({target.email})
                        </p>
                        <p className="text-muted-foreground pt-1">
                            Approval Validity: 30 days (UTC) from approval timestamp
                        </p>
                    </div>

                    {approveDisabled && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
                            {target.securityNotice ??
                                "Approval is disabled because identity verification is unavailable."}
                        </div>
                    )}

                    {backendError && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                            {backendError}
                        </div>
                    )}
                </div>
            </ConfirmActionModal>
        );
    }

    const handleConfirmReject = () => {
        if (loading) return;
        const err = validateRejectionReasonInput(reason);
        if (err) {
            setValidationError(err);
            return;
        }
        setValidationError(null);
        void onConfirmReject(reason.trim());
    };

    return (
        <ConfirmActionModal
            title="Reject Admin Application?"
            message={`Rejecting ${target.fullName}'s application enforces a 7-day cooldown from the review timestamp before they may submit a new application.`}
            confirmLabel="Confirm Rejection"
            loading={loading}
            onCancel={onCancel}
            onConfirm={handleConfirmReject}
        >
            <div className="space-y-2">
                <Label
                    htmlFor="superadmin-reject-reason"
                    className="text-xs text-foreground"
                >
                    Rejection Reason *
                </Label>
                <textarea
                    id="superadmin-reject-reason"
                    rows={4}
                    maxLength={ADMIN_REJECTION_REASON_MAX_LENGTH}
                    disabled={loading}
                    placeholder={`Explain clearly why the application is rejected (${ADMIN_REJECTION_REASON_MIN_LENGTH} to ${ADMIN_REJECTION_REASON_MAX_LENGTH} characters)...`}
                    value={reason}
                    onChange={(e) => {
                        setReason(e.target.value);
                        if (validationError) setValidationError(null);
                    }}
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-50"
                />
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                        Minimum {ADMIN_REJECTION_REASON_MIN_LENGTH} characters
                    </span>
                    <span>
                        {reason.trim().length}/{ADMIN_REJECTION_REASON_MAX_LENGTH}
                    </span>
                </div>

                {validationError && (
                    <p className="text-xs text-destructive" role="alert">
                        {validationError}
                    </p>
                )}

                {backendError && (
                    <p
                        className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
                        role="alert"
                    >
                        {backendError}
                    </p>
                )}
            </div>
        </ConfirmActionModal>
    );
};

export const AdminApplicationReviewModals: React.FC<
    AdminApplicationReviewModalsProps
> = (props) => {
    const { target, actionType } = props;
    if (!target || !actionType) {
        return null;
    }

    return (
        <InnerReviewModal
            key={`${actionType}-${target.id}`}
            {...props}
            target={target}
            actionType={actionType}
        />
    );
};
