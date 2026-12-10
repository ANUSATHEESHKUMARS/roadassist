import React, { useState } from "react";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import { Label } from "@/components/ui/label";
import type { AdminBankSubmissionListItem } from "@/types/admin/adminBank";
import { validateAdminBankReason } from "@/utils/mechanicBankValidation";

export type AdminBankActionType =
    | "approve"
    | "reject"
    | "request_corrections"
    | null;

interface AdminBankActionModalsProps {
    submission: AdminBankSubmissionListItem | null;
    actionType: AdminBankActionType;
    loading: boolean;
    onCancel: () => void;
    onConfirmApprove: (note?: string) => Promise<void>;
    onConfirmReject: (reason: string) => Promise<void>;
    onConfirmRequestCorrections: (reason: string) => Promise<void>;
}

const InnerActionModal: React.FC<{
    submission: AdminBankSubmissionListItem;
    actionType: Exclude<AdminBankActionType, null>;
    loading: boolean;
    onCancel: () => void;
    onConfirmApprove: (note?: string) => Promise<void>;
    onConfirmReject: (reason: string) => Promise<void>;
    onConfirmRequestCorrections: (reason: string) => Promise<void>;
}> = ({
    submission,
    actionType,
    loading,
    onCancel,
    onConfirmApprove,
    onConfirmReject,
    onConfirmRequestCorrections,
}) => {
    const [textValue, setTextValue] = useState("");
    const [validationError, setValidationError] = useState<string | null>(null);

    const identityLabel = `${submission.mechanicName} (${submission.maskedAccountNumber} · ${submission.ifscCode})`;

    if (actionType === "approve") {
        return (
            <ConfirmActionModal
                title="Approve Mechanic Bank Details?"
                message={`You are approving the bank submission for ${identityLabel}. This internal RoadAssist review validates format and submission consistency only and does not independently verify live bank account ownership.`}
                confirmLabel="Approve Submission"
                loading={loading}
                onCancel={onCancel}
                onConfirm={() => {
                    void onConfirmApprove(textValue);
                }}
            >
                <div className="space-y-1.5">
                    <Label
                        htmlFor="admin-bank-approve-note"
                        className="text-xs text-muted-foreground"
                    >
                        Optional Review Note
                    </Label>
                    <textarea
                        id="admin-bank-approve-note"
                        rows={3}
                        maxLength={500}
                        disabled={loading}
                        placeholder="Optional internal note for the verification log..."
                        value={textValue}
                        onChange={(e) => setTextValue(e.target.value)}
                        className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-50"
                    />
                </div>
            </ConfirmActionModal>
        );
    }

    const isReject = actionType === "reject";
    const actionLabel = isReject ? "reject" : "request corrections";

    const handleSubmitReason = () => {
        const error = validateAdminBankReason(textValue, actionLabel);
        if (error) {
            setValidationError(error);
            return;
        }
        setValidationError(null);
        if (isReject) {
            void onConfirmReject(textValue);
        } else {
            void onConfirmRequestCorrections(textValue);
        }
    };

    return (
        <ConfirmActionModal
            title={
                isReject
                    ? "Reject Bank Submission?"
                    : "Request Bank Detail Corrections?"
            }
            message={
                isReject
                    ? `Rejecting ${identityLabel} notifies the mechanic with your feedback so they can address issues and resubmit.`
                    : `Requesting corrections for ${identityLabel} asks the mechanic to fix specific fields and resubmit.`
            }
            confirmLabel={isReject ? "Confirm Rejection" : "Send Correction Request"}
            loading={loading}
            onCancel={onCancel}
            onConfirm={handleSubmitReason}
        >
            <div className="space-y-1.5">
                <Label
                    htmlFor="admin-bank-reason"
                    className="text-xs text-foreground"
                >
                    {isReject ? "Rejection Reason *" : "Required Corrections *"}
                </Label>
                <textarea
                    id="admin-bank-reason"
                    rows={4}
                    maxLength={500}
                    disabled={loading}
                    placeholder="Provide clear feedback (5 to 500 characters)..."
                    value={textValue}
                    onChange={(e) => {
                        setTextValue(e.target.value);
                        if (validationError) setValidationError(null);
                    }}
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-50"
                />
                {validationError && (
                    <p className="text-[11px] text-red-400">
                        {validationError}
                    </p>
                )}
            </div>
        </ConfirmActionModal>
    );
};

export const AdminBankActionModals: React.FC<AdminBankActionModalsProps> = (
    props
) => {
    const { submission, actionType } = props;
    if (!submission || !actionType) {
        return null;
    }

    return (
        <InnerActionModal
            key={`${actionType}-${submission.id}`}
            {...props}
            submission={submission}
            actionType={actionType}
        />
    );
};
