import crypto from "node:crypto";
import type {
    CsrfBindingInput,
    CsrfTokenScope,
    ICsrfTokenService,
    IssuedCsrfToken,
    VerifyCsrfTokenResult,
} from "../../application/contracts/ICsrfTokenService.ts";

export const CSRF_TOKEN_VERSION = "v1";
export const CSRF_MAX_TOKEN_LENGTH = 512;

const BASE64URL_SEGMENT_REGEX = /^[A-Za-z0-9_-]+$/;
const EXPIRY_SECONDS_REGEX = /^\d{1,16}$/;

export class HmacCsrfTokenService implements ICsrfTokenService {
    constructor(
        private readonly secret: string | Buffer,
        private readonly ttlSeconds: number,
        private readonly clock: () => Date = () => new Date()
    ) {
        if (
            (typeof secret === "string" && secret.length < 32) ||
            (Buffer.isBuffer(secret) && secret.length < 32)
        ) {
            throw new Error(
                "HmacCsrfTokenService requires at least 32 bytes of key material"
            );
        }
        if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds <= 0) {
            throw new Error(
                "HmacCsrfTokenService requires a positive integer ttlSeconds"
            );
        }
    }

    generatePreAuthId(): string {
        return crypto.randomBytes(32).toString("base64url");
    }

    issueToken(binding: CsrfBindingInput): IssuedCsrfToken {
        const nowMs = this.clock().getTime();
        const expiresAtMs = nowMs + this.ttlSeconds * 1000;
        const expiresAtSec = Math.floor(expiresAtMs / 1000);
        const nonce = crypto.randomBytes(32).toString("base64url");
        const bindingDigest = this.computeBindingDigest(binding);

        const canonicalPayload = this.buildCanonicalSigningInput(
            CSRF_TOKEN_VERSION,
            binding.scope,
            nonce,
            String(expiresAtSec),
            bindingDigest
        );

        const signature = this.signPayload(canonicalPayload);
        const token = `${CSRF_TOKEN_VERSION}.${binding.scope}.${nonce}.${expiresAtSec}.${signature}`;

        return {
            token,
            expiresInSeconds: this.ttlSeconds,
            expiresAt: new Date(expiresAtSec * 1000),
            scope: binding.scope,
        };
    }

    verifyToken(
        rawToken: string,
        expectedBinding: CsrfBindingInput
    ): VerifyCsrfTokenResult {
        if (typeof rawToken !== "string") {
            return {
                valid: false,
                code: "CSRF_TOKEN_MISSING",
                message: "CSRF token header is required",
            };
        }

        const trimmed = rawToken.trim();
        if (trimmed.length === 0) {
            return {
                valid: false,
                code: "CSRF_TOKEN_MISSING",
                message: "CSRF token header is required",
            };
        }

        if (trimmed.length > CSRF_MAX_TOKEN_LENGTH) {
            return {
                valid: false,
                code: "CSRF_TOKEN_INVALID",
                message: "Invalid CSRF token format",
            };
        }

        const parts = trimmed.split(".");
        if (parts.length !== 5) {
            return {
                valid: false,
                code: "CSRF_TOKEN_INVALID",
                message: "Invalid CSRF token structure",
            };
        }

        const [version, tokenScope, nonce, expRaw, providedSignature] = parts;
        if (
            version !== CSRF_TOKEN_VERSION ||
            (tokenScope !== "preauth" && tokenScope !== "auth") ||
            !nonce ||
            nonce.length < 16 ||
            !BASE64URL_SEGMENT_REGEX.test(nonce) ||
            !expRaw ||
            !EXPIRY_SECONDS_REGEX.test(expRaw) ||
            !providedSignature ||
            !BASE64URL_SEGMENT_REGEX.test(providedSignature)
        ) {
            return {
                valid: false,
                code: "CSRF_TOKEN_INVALID",
                message: "Malformed CSRF token encoding",
            };
        }

        // First verify cryptographic authenticity against the expected binding OR token scope
        if (tokenScope !== expectedBinding.scope) {
            return {
                valid: false,
                code: "CSRF_SESSION_MISMATCH",
                message: "CSRF token does not match the current session context",
            };
        }

        const expectedBindingDigest = this.computeBindingDigest(expectedBinding);
        const canonicalPayload = this.buildCanonicalSigningInput(
            version,
            tokenScope,
            nonce,
            expRaw,
            expectedBindingDigest
        );
        const expectedSignature = this.signPayload(canonicalPayload);

        if (!this.timingSafeEqualStrings(providedSignature, expectedSignature)) {
            // Check whether token might be structurally signed for another binding vs tampered
            return {
                valid: false,
                code: "CSRF_TOKEN_INVALID",
                message: "Invalid CSRF token signature or session binding",
            };
        }

        const expiresAtSec = Number(expRaw);
        const nowSec = Math.floor(this.clock().getTime() / 1000);
        if (!Number.isSafeInteger(expiresAtSec) || nowSec >= expiresAtSec) {
            return {
                valid: false,
                code: "CSRF_TOKEN_EXPIRED",
                message: "CSRF token has expired",
            };
        }

        return {
            valid: true,
            scope: tokenScope as CsrfTokenScope,
            expiresAt: new Date(expiresAtSec * 1000),
        };
    }

    private computeBindingDigest(binding: CsrfBindingInput): string {
        const material =
            binding.scope === "auth"
                ? `auth|${binding.userId.trim()}|${binding.sessionId.trim()}`
                : `preauth|${binding.preAuthId.trim()}`;

        return crypto
            .createHmac("sha256", this.secret)
            .update(`binding:${material}`)
            .digest("base64url");
    }

    private buildCanonicalSigningInput(
        version: string,
        scope: string,
        nonce: string,
        expiresAtSec: string,
        bindingDigest: string
    ): string {
        return `${version}|${scope}|${nonce}|${expiresAtSec}|${bindingDigest}`;
    }

    private signPayload(canonicalPayload: string): string {
        return crypto
            .createHmac("sha256", this.secret)
            .update(canonicalPayload)
            .digest("base64url");
    }

    private timingSafeEqualStrings(a: string, b: string): boolean {
        const bufA = Buffer.from(a, "utf8");
        const bufB = Buffer.from(b, "utf8");
        if (bufA.length !== bufB.length) {
            return false;
        }
        return crypto.timingSafeEqual(bufA, bufB);
    }
}

