export type AdminApplicationStatus =
    | "pending"
    | "approved"
    | "rejected"
    | "withdrawn"
    | "expired";

export type AdminIdentityDocumentType =
    | "driving_license"
    | "voter_id"
    | "passport";

export type AdminIdentityUploadStatus = "uploaded" | "attached" | "failed";

export type AdminIdentityScanStatus =
    | "pending"
    | "scanning"
    | "clean"
    | "infected"
    | "failed";

export type AdminIdentityVerificationStatus =
    | "pending"
    | "verified"
    | "failed";

export type IdentityVerificationReviewMode =
    | "manual"
    | "guardduty"
    | "disabled";

export type AdminApplicationFilterStatus = AdminApplicationStatus | "all";

export type AdminApplicationSortField =
    | "createdAt"
    | "reviewedAt"
    | "status"
    | "fullName";

export type SortOrder = "asc" | "desc";

export interface SuperAdminApplicationSummary {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    occupation: string;
    identityDocumentType: AdminIdentityDocumentType;
    status: AdminApplicationStatus;
    storedStatus: AdminApplicationStatus;
    submittedAt: string;
    reviewedAt?: string;
    approvalExpiresAt?: string;
    rejectionReason?: string;
    withdrawnAt?: string;
    updatedAt: string;
}

export interface AdminApplicationPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface SuperAdminApplicationListResponse {
    applications: SuperAdminApplicationSummary[];
    pagination: AdminApplicationPagination;
}

export interface SuperAdminApplicationStats {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    withdrawn: number;
    expired: number;
}

export interface SuperAdminIdentityDocumentMetadata {
    id: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType?: string;
    fileSizeBytes?: number;
    uploadStatus?: AdminIdentityUploadStatus;
    uploadedAt?: string;
    scanStatus: AdminIdentityScanStatus;
    scanProvider?: string;
    scannedAt?: string;
    scanFailureReason?: string;
    identityVerificationStatus: AdminIdentityVerificationStatus;
    identityVerifiedBy?: string;
    identityVerifiedAt?: string;
    documentReviewAvailable: boolean;
    canApproveApplication: boolean;
    securityNotice: string;
    unavailabilityCode?: string;
    reviewMode?: IdentityVerificationReviewMode;
}

export interface SuperAdminApplicationDetailRecord {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    status: AdminApplicationStatus;
    storedStatus: AdminApplicationStatus;
    termsAccepted: true;
    termsAcceptedAt: string;
    termsVersion: string;
    reviewedBy?: string;
    reviewedAt?: string;
    rejectionReason?: string;
    approvalExpiresAt?: string;
    missingApprovalExpiryMetadata?: boolean;
    withdrawnAt?: string;
    nextEligibleAt?: string;
    createdAt: string;
    updatedAt: string;
}

export interface SuperAdminApplicationDetail {
    application: SuperAdminApplicationDetailRecord;
    identityDocument: SuperAdminIdentityDocumentMetadata;
}

export interface SuperAdminApplicationHistoryResponse {
    applicationId: string;
    applicantId: string;
    applications: SuperAdminApplicationSummary[];
    pagination: AdminApplicationPagination;
}

export interface SuperAdminApplicationDocumentAccess {
    available: boolean;
    documentId: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType?: string;
    accessUrl?: string;
    signedUrl?: string;
    expiresInSeconds?: number;
    expiresAt?: string;
    deliveryMode?: "attachment";
    reasonCode?: string;
    reason?: string;
}

export interface SuperAdminIdentityVerificationResult {
    applicationId: string;
    documentId: string;
    identityVerificationStatus: AdminIdentityVerificationStatus;
    identityVerifiedBy: string;
    identityVerifiedAt: string;
    canApproveApplication: boolean;
}

export interface SuperAdminRescanDocumentResult {
    applicationId: string;
    documentId: string;
    scanStatus: AdminIdentityScanStatus;
    message: string;
}

export interface SuperAdminApplicationListQuery {
    page?: number;
    limit?: number;
    search?: string;
    status?: AdminApplicationFilterStatus;
    sortBy?: AdminApplicationSortField;
    sortOrder?: SortOrder;
}

export interface ApplicantAdminApplication {
    id: string;
    status: AdminApplicationStatus;
    fullName: string;
    email: string;
    phoneNumber: string;
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: string;
    identityDocumentType: AdminIdentityDocumentType;
    documentUploadStatus?: AdminIdentityUploadStatus;
    termsAcceptedAt: string;
    termsVersion: string;
    rejectionReason?: string;
    reviewedAt?: string;
    approvalExpiresAt?: string;
    withdrawnAt?: string;
    nextEligibleAt?: string;
    createdAt: string;
    updatedAt: string;
}

export interface ApplicantApplicationConfig {
    termsAvailable: boolean;
    termsVersion?: string;
    isDraftTerms: boolean;
    termsUnavailableReason?: string;
    profileComplete: boolean;
    missingProfileFields: string[];
    canApplyByRole: boolean;
    roleEligibilityReason?: string;
}

export interface ApplicantApplicationHistoryResponse {
    applications: ApplicantAdminApplication[];
    pagination: AdminApplicationPagination;
}

export interface UploadedIdentityDocument {
    id: string;
    documentType: AdminIdentityDocumentType;
    verifiedMimeType: string;
    fileSizeBytes: number;
    uploadStatus: AdminIdentityUploadStatus;
    uploadedAt: string;
}

export interface SubmitAdminApplicationPayload {
    address: string;
    occupation: string;
    managementExperience?: string;
    motivation: string;
    identityDocumentId: string;
    identityDocumentType: AdminIdentityDocumentType;
    termsAccepted: true;
    termsVersion: string;
}

export type AdminSubscriptionCurrency = "INR";

export type EffectiveAdminSubscriptionStatus = "active" | "expired";

export type MyAdminSubscriptionAccountStatus =
    | "active"
    | "expired"
    | "grandfathered"
    | "suspended"
    | "none";

export type AdminSubscriptionPurchaseType = "initial" | "renewal";

export type AdminSubscriptionPaymentStatus =
    | "created"
    | "captured"
    | "failed"
    | "requires_reconciliation"
    | "expired"
    | "refunded";

export interface PublicAdminSubscriptionPlan {
    id: string;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: AdminSubscriptionCurrency;
    durationDays: number;
}

export interface AdminSubscriptionSummary {
    id: string;
    planId: string;
    planCode: string;
    planName: string;
    pricePaise: number;
    durationDays: number;
    currency: AdminSubscriptionCurrency;
    status: EffectiveAdminSubscriptionStatus;
    startsAt: string;
    expiresAt: string;
    remainingDays: number;
    manualRenewalOnly: true;
}

export interface AdminSubscriptionPaymentRecord {
    id: string;
    planId: string;
    planCode: string;
    planName: string;
    durationDays: number;
    purchaseType: AdminSubscriptionPurchaseType;
    amountInPaise: number;
    currency: AdminSubscriptionCurrency;
    razorpayOrderId: string;
    razorpayPaymentId?: string;
    status: AdminSubscriptionPaymentStatus;
    checkoutExpiresAt: string;
    failureReason?: string;
    paidAt?: string;
    processedAt?: string;
    createdAt?: string;
}

export interface AdminSubscriptionEligibility {
    canPurchaseInitial: boolean;
    canRenew?: boolean;
    renewalReasonCode?: string;
    renewalReason?: string;
    eligibleApplicationId?: string;
    approvalExpiresAt?: string;
    reasonCode?: string;
    reason?: string;
    pendingReconciliationPaymentId?: string;
}

export interface MyAdminSubscriptionStatusResponse {
    status: MyAdminSubscriptionAccountStatus;
    planName?: string;
    startsAt?: string;
    expiresAt?: string;
    remainingDays: number;
    isGrandfatheredAdmin: boolean;
    adminSuspended: boolean;
    canAccessAdmin: boolean;
    subscription: AdminSubscriptionSummary | null;
    eligibility: AdminSubscriptionEligibility;
    latestPayment: AdminSubscriptionPaymentRecord | null;
}

export interface AdminSubscriptionPaymentHistoryResponse {
    payments: AdminSubscriptionPaymentRecord[];
    pagination: AdminApplicationPagination;
}

export interface CreateAdminSubscriptionOrderPayload {
    planId: string;
}

export interface CreateAdminSubscriptionOrderResponse {
    paymentId: string;
    orderId: string;
    razorpayOrderId: string;
    amount: number;
    amountInPaise: number;
    currency: AdminSubscriptionCurrency;
    keyId: string;
    planId: string;
    planCode: string;
    planName: string;
    durationDays: number;
    purchaseType: AdminSubscriptionPurchaseType;
    checkoutExpiresAt: string;
    reusedExistingOrder: boolean;
}

export interface VerifyAdminSubscriptionPaymentPayload {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
}

export interface VerifyAdminSubscriptionPaymentResponse {
    alreadyProcessed: boolean;
    status: "active";
    planName: string;
    startsAt: string;
    expiresAt: string;
    canAccessAdmin: boolean;
    roles: string[];
    activeRole: string;
    subscription: AdminSubscriptionSummary;
    payment: AdminSubscriptionPaymentRecord;
}

export interface RecoverAdminSubscriptionPaymentPayload {
    paymentId?: string;
    razorpayOrderId?: string;
}

export type RecoverAdminSubscriptionPaymentOutcome =
    | "settled"
    | "already_settled"
    | "pending_gateway"
    | "failed"
    | "expired"
    | "requires_reconciliation"
    | "refunded"
    | "no_payment";

export interface RecoverAdminSubscriptionPaymentResponse {
    outcome: RecoverAdminSubscriptionPaymentOutcome;
    message: string;
    payment: AdminSubscriptionPaymentRecord | null;
    settlement?: VerifyAdminSubscriptionPaymentResponse;
}


