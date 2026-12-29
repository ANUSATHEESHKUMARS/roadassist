export interface AdminPartnerTermsSection {
    id: string;
    title: string;
    points: readonly string[];
}

export interface AdminPartnerTermsDocument {
    version: string;
    title: string;
    subtitle: string;
    draftNotice: string;
    sections: readonly AdminPartnerTermsSection[];
}

export const ADMIN_PARTNER_TERMS_VERSION = "ADMIN_PARTNER_TERMS_V2" as const;

const ADMIN_PARTNER_TERMS_V2_DOCUMENT: AdminPartnerTermsDocument = {
    version: ADMIN_PARTNER_TERMS_VERSION,
    title: "RoadAssist Admin Partner Terms & Conditions",
    subtitle:
        "Review all operational, verification, subscription, commission, and privacy terms carefully before submitting your Admin Partner application.",
    draftNotice:
        "Draft Policy Notice: These terms reflect current RoadAssist Enterprise workflows (including manual identity document verification in demonstration mode) and are presented for applicant review prior to submission.",
    sections: [
        {
            id: "eligibility-and-accuracy",
            title: "1. Applicant Eligibility & Genuine Information",
            points: [
                "You must apply using an active normal User account with complete verified profile information (full name, email address, and phone number).",
                "Accounts that are blocked, or that already hold Admin or Super Admin privileges, are not eligible to submit a new Admin Partner application.",
                "All submitted details—including residential address, current occupation, optional management experience, and motivation—must be accurate, truthful, and your own. Submitting false or misleading information is grounds for rejection or later privilege suspension.",
                "Only one active (pending or approved) Admin application may exist on an account at any time.",
            ],
        },
        {
            id: "identity-verification",
            title: "2. Identity Document Validation & Manual Identity Verification",
            points: [
                "You must upload a valid personal identity document (Driving License, Voter ID Card, or Passport) in PDF, JPEG, or PNG format not exceeding 5 MB. Uploads are subject to hourly rate limits and validated on the server for file size, MIME-to-extension consistency, binary file signatures, and blocked executable or archive formats.",
                "Manual identity verification is distinct from automated malware scanning: when manual review mode is active without an automated scanner, uploaded documents do not undergo automated malware scanning and are never marked or represented as malware-free. Automated malware screening applies only when an automated scan provider is explicitly enabled in the environment.",
                "An authorized Super Admin retrieves the submitted document through a short-lived private attachment link and must manually verify that the identity proof matches your application details before the application can be approved.",
            ],
        },
        {
            id: "review-validity-cooldown",
            title: "3. Super Admin Review, 30-Day Approval Validity & 7-Day Rejection Cooldown",
            points: [
                "Applications are reviewed at the discretion of an authorized Super Admin, who may approve or reject the application with a recorded reason. Pending applications may be withdrawn by you prior to review.",
                "An approved application remains valid for 30 calendar days from approval to complete initial Admin subscription activation. If an Admin subscription is not activated before approval expires, the approval transitions to expired status and a new application is required.",
                "If an application is rejected, a mandatory 7-day cooldown period from the review timestamp applies before you may submit a new application.",
            ],
        },
        {
            id: "subscription-and-renewal",
            title: "4. Admin Subscription Activation, Manual Renewal & Portal Access",
            points: [
                "Admin role access is activated only after completing payment through Razorpay for an active Admin subscription plan configured by Super Admin while your approval remains valid and identity verification is confirmed.",
                "Subscription pricing and validity duration are determined by the active plan selected at checkout. Plan terms are snapshotted onto each checkout order.",
                "All Admin subscriptions use manual renewal only; there are no automatic recurring charges or auto-renewals. Early manual renewal extends your existing expiration date, while renewal after expiration begins a new validity window upon payment settlement.",
                "If your paid Admin subscription expires without renewal, access to Admin portal APIs and live Admin socket features is restricted until you renew, while your underlying User account remains accessible.",
            ],
        },
        {
            id: "reconciliation-and-refunds",
            title: "5. Payment Reconciliation, Cancellation & No Guaranteed Earnings",
            points: [
                "Self-service mid-term subscription cancellation and automated refunds are not provided within the Admin portal.",
                "Captured payments that encounter checkout expiration, duplicate subscription state, or eligibility mismatches are retained under reconciliation status for Super Admin verification and manual payment reconciliation.",
                "Acceptance as an Admin Partner and purchase of an Admin subscription do not guarantee minimum job volume, bookings, or fixed earnings.",
            ],
        },
        {
            id: "responsibilities-and-commissions",
            title: "6. Platform-Wide Admin Responsibilities & Commission Structure",
            points: [
                "Approved and actively subscribed Admins hold platform-wide operational responsibilities with no regional, district, or location-based restrictions or territorial exclusivity.",
                "Admin permissions cover customer account management, mechanic onboarding and specialization verification, mechanic category management, mechanic bank detail verification, public media management, live job monitoring, review and report moderation, customer complaint investigation and mechanic disciplinary actions, and Admin commission wallet tracking.",
                "Under the current platform commission structure, Admins earn a fixed ₹40 share per completed ₹800 base scheduled slot booking (with ₹700 allocated to the mechanic and ₹60 to the platform) and 0% commission on emergency roadside assistance requests.",
                "You must exercise moderation, complaint, verification, and financial review tools fairly, confidentially, and strictly for legitimate platform operations.",
            ],
        },
        {
            id: "suspension-and-restoration",
            title: "7. Super Admin Suspension & Restoration Authority",
            points: [
                "Super Admins retain full authority to suspend an Admin account's Admin privileges with a recorded reason for policy violations, misuse of moderation or verification controls, fraud, or operational misconduct.",
                "Upon suspension, active Admin portal privileges and live Admin socket sessions are immediately revoked, active role access reverts away from Admin, and subscription renewals are blocked until a Super Admin explicitly restores Admin access.",
            ],
        },
        {
            id: "document-privacy",
            title: "8. Identity Document Privacy & Restricted Storage Controls",
            points: [
                "Uploaded identity documents are stored in private AWS S3 storage under user-scoped keys with attachment-only delivery headers and strict no-cache directives.",
                "Raw storage keys are not exposed in application or reviewer interfaces. Authorized access is delivered solely via short-lived signed attachment URLs (60–300 seconds; 120 seconds default for reviewers) restricted to authorized owners and Super Admin reviewers.",
                "Historical application records and attached identity documents remain retained in private platform storage and audit records for review traceability; automated time-based purging of submitted identity files is not presently active.",
            ],
        },
    ],
};

export const ADMIN_PARTNER_TERMS_BY_VERSION: Readonly<
    Record<string, AdminPartnerTermsDocument>
> = {
    [ADMIN_PARTNER_TERMS_VERSION]: ADMIN_PARTNER_TERMS_V2_DOCUMENT,
};

export function resolveAdminPartnerTermsDocument(
    version: string | undefined
): AdminPartnerTermsDocument | null {
    const normalized = version?.trim();
    if (!normalized) {
        return null;
    }

    return ADMIN_PARTNER_TERMS_BY_VERSION[normalized] ?? null;
}

