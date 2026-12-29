import { AppError } from "../../shared/errors/AppError.ts";

export const DEFAULT_UNAPPROVED_ADMIN_TERMS_VERSION = "UNAPPROVED_DRAFT_TERMS_V1";

const UNAPPROVED_TERMS_VERSION_PATTERN = /^(?:unapproved|draft)(?:[_-]|$)/i;

export function isUnapprovedOrDraftTermsVersion(version: string): boolean {
    const trimmed = version.trim();
    return (
        trimmed.length === 0 ||
        trimmed === DEFAULT_UNAPPROVED_ADMIN_TERMS_VERSION ||
        UNAPPROVED_TERMS_VERSION_PATTERN.test(trimmed)
    );
}

/**
 * Technical terms version sourced from environment configuration.
 * In production (`NODE_ENV === "production"`), fails closed unless an
 * explicitly approved, non-draft version is configured.
 */
export function resolveAdminApplicationTermsVersion(): string {
    const configured = process.env.ADMIN_APPLICATION_TERMS_VERSION?.trim();
    const isProduction = process.env.NODE_ENV === "production";

    if (isProduction) {
        if (!configured || isUnapprovedOrDraftTermsVersion(configured)) {
            throw new AppError(
                "Approved Admin application terms version is not configured for production",
                503,
                "ADMIN_TERMS_NOT_CONFIGURED"
            );
        }
        return configured;
    }

    return configured && configured.length > 0
        ? configured
        : DEFAULT_UNAPPROVED_ADMIN_TERMS_VERSION;
}

export const ADMIN_IDENTITY_SIGNED_URL_TTL_SECONDS = 300;
export const ADMIN_IDENTITY_REVIEW_URL_DEFAULT_TTL_SECONDS = 120;
export const ADMIN_IDENTITY_REVIEW_URL_MIN_TTL_SECONDS = 60;
export const ADMIN_IDENTITY_REVIEW_URL_MAX_TTL_SECONDS = 300;
export const ADMIN_IDENTITY_UPLOAD_RATE_LIMIT_MAX = 10;
export const ADMIN_IDENTITY_UPLOAD_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export const ADMIN_APPLICATION_HISTORY_DEFAULT_PAGE = 1;
export const ADMIN_APPLICATION_HISTORY_DEFAULT_LIMIT = 10;
export const ADMIN_APPLICATION_HISTORY_MAX_LIMIT = 50;

export type SupportedIdentityScanProvider = "guardduty" | "manual" | "disabled";

const DEMO_ALLOWED_USER_ID_REGEX = /^[a-f0-9]{24}$/;

export interface AdminIdentityScanConfig {
    provider: SupportedIdentityScanProvider;
    documentUrlTtlSeconds: number;
    guardDutyWebhookSecret?: string;
    expectedAwsAccountId?: string;
    allowS3TagSync: boolean;
    allowManualInProduction: boolean;
    isProduction: boolean;
    allowedManualUserIds: ReadonlySet<string>;
}

export function parseAllowedManualUserIds(
    rawValue: string | undefined
): ReadonlySet<string> {
    const trimmed = rawValue?.trim() ?? "";
    if (!trimmed) {
        return new Set<string>();
    }

    const parsedIds = new Set<string>();
    const entries = trimmed
        .split(",")
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry.length > 0);

    for (const entry of entries) {
        if (!DEMO_ALLOWED_USER_ID_REGEX.test(entry)) {
            throw new Error(
                `Invalid ObjectId in ADMIN_IDENTITY_DEMO_ALLOWED_USER_IDS: '${entry}'`
            );
        }
        parsedIds.add(entry);
    }

    return parsedIds;
}

export function resolveAdminIdentityScanConfig(
    env: Record<string, string | undefined> = process.env
): AdminIdentityScanConfig {
    const rawProvider = env.ADMIN_IDENTITY_SCAN_PROVIDER?.trim().toLowerCase() ?? "";
    const isProduction = (env.NODE_ENV?.trim().toLowerCase() ?? "") === "production";
    const allowManualInProduction =
        env.ADMIN_IDENTITY_ALLOW_MANUAL_IN_PRODUCTION?.trim().toLowerCase() ===
        "true";
    const allowedManualUserIds = parseAllowedManualUserIds(
        env.ADMIN_IDENTITY_DEMO_ALLOWED_USER_IDS
    );

    let provider: SupportedIdentityScanProvider = "disabled";
    if (rawProvider === "guardduty") {
        provider = "guardduty";
    } else if (rawProvider === "manual") {
        if (isProduction && !allowManualInProduction) {
            throw new Error(
                "ADMIN_IDENTITY_SCAN_PROVIDER=manual is not allowed in production environments without ADMIN_IDENTITY_ALLOW_MANUAL_IN_PRODUCTION=true and an approved controlled demonstration policy"
            );
        }
        provider = "manual";
    } else if (rawProvider !== "" && rawProvider !== "disabled") {
        throw new Error(
            `Unsupported ADMIN_IDENTITY_SCAN_PROVIDER: '${rawProvider}'. Supported values are 'guardduty', 'manual', or 'disabled'`
        );
    }

    const rawTtl = env.ADMIN_IDENTITY_DOCUMENT_URL_TTL_SECONDS?.trim();
    let documentUrlTtlSeconds = ADMIN_IDENTITY_REVIEW_URL_DEFAULT_TTL_SECONDS;
    if (rawTtl) {
        const parsed = Number(rawTtl);
        if (
            !Number.isSafeInteger(parsed) ||
            parsed < ADMIN_IDENTITY_REVIEW_URL_MIN_TTL_SECONDS ||
            parsed > ADMIN_IDENTITY_REVIEW_URL_MAX_TTL_SECONDS
        ) {
            throw new Error(
                `ADMIN_IDENTITY_DOCUMENT_URL_TTL_SECONDS must be an integer between ${ADMIN_IDENTITY_REVIEW_URL_MIN_TTL_SECONDS} and ${ADMIN_IDENTITY_REVIEW_URL_MAX_TTL_SECONDS}`
            );
        }
        documentUrlTtlSeconds = parsed;
    }

    const rawWebhookSecret = env.GUARDDUTY_WEBHOOK_SECRET?.trim();
    if (rawWebhookSecret && rawWebhookSecret.length < 32) {
        throw new Error(
            "GUARDDUTY_WEBHOOK_SECRET must be at least 32 characters when configured"
        );
    }

    const rawAccountId = env.ADMIN_IDENTITY_EXPECTED_AWS_ACCOUNT_ID?.trim();
    if (rawAccountId && !/^\d{12}$/.test(rawAccountId)) {
        throw new Error(
            "ADMIN_IDENTITY_EXPECTED_AWS_ACCOUNT_ID must be a 12-digit AWS account ID"
        );
    }

    const allowS3TagSync =
        provider === "guardduty" &&
        env.ADMIN_IDENTITY_ALLOW_S3_TAG_SYNC?.trim().toLowerCase() !== "false";

    return {
        provider,
        documentUrlTtlSeconds,
        ...(rawWebhookSecret ? { guardDutyWebhookSecret: rawWebhookSecret } : {}),
        ...(rawAccountId ? { expectedAwsAccountId: rawAccountId } : {}),
        allowS3TagSync,
        allowManualInProduction:
            provider === "manual" && isProduction && allowManualInProduction,
        isProduction,
        allowedManualUserIds,
    };
}

