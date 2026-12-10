import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes,
} from "node:crypto";
import type { IBankEncryptionService } from "../../application/contracts/IBankEncryptionService.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const PAYLOAD_VERSION = "v1";
const HEX_KEY_REGEX = /^[0-9a-fA-F]{64}$/;

export class AesBankEncryptionService implements IBankEncryptionService {
    private readonly keyBuffer: Buffer | null;

    constructor(configuredKey?: string) {
        this.keyBuffer =
            configuredKey !== undefined
                ? AesBankEncryptionService.deriveKey(configuredKey)
                : null;
    }

    private getKey(): Buffer {
        if (this.keyBuffer) {
            return this.keyBuffer;
        }
        const envKey = process.env.BANK_ENCRYPTION_KEY;
        if (!envKey || envKey.trim() === "") {
            throw new Error(
                "BANK_ENCRYPTION_KEY environment variable is required to encrypt or decrypt bank account details"
            );
        }
        return AesBankEncryptionService.deriveKey(envKey);
    }

    private static deriveKey(rawKey: string): Buffer {
        const trimmed = rawKey.trim();
        if (!trimmed) {
            throw new Error("BANK_ENCRYPTION_KEY cannot be empty");
        }
        if (HEX_KEY_REGEX.test(trimmed)) {
            return Buffer.from(trimmed, "hex");
        }
        const base64Candidate = Buffer.from(trimmed, "base64");
        if (base64Candidate.length === 32) {
            return base64Candidate;
        }
        if (trimmed.length < 16) {
            throw new Error(
                "BANK_ENCRYPTION_KEY must be a 64-character hex string, 32-byte base64 key, or passphrase of at least 16 characters"
            );
        }
        return createHash("sha256").update(trimmed, "utf8").digest();
    }

    encrypt(plainAccountNumber: string): string {
        const normalized = plainAccountNumber.trim();
        if (!normalized) {
            throw new Error("Account number cannot be empty during encryption");
        }
        const key = this.getKey();
        const iv = randomBytes(IV_LENGTH_BYTES);
        const cipher = createCipheriv(ALGORITHM, key, iv);
        const encrypted = Buffer.concat([
            cipher.update(normalized, "utf8"),
            cipher.final(),
        ]);
        const authTag = cipher.getAuthTag();
        return [
            PAYLOAD_VERSION,
            iv.toString("base64"),
            authTag.toString("base64"),
            encrypted.toString("base64"),
        ].join(":");
    }

    decrypt(encryptedPayload: string): string {
        const parts = encryptedPayload.split(":");
        if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
            throw new Error("Unsupported or malformed encrypted bank payload");
        }
        const [, ivB64, authTagB64, cipherB64] = parts;
        if (!ivB64 || !authTagB64 || !cipherB64) {
            throw new Error("Incomplete encrypted bank payload");
        }
        const key = this.getKey();
        const iv = Buffer.from(ivB64, "base64");
        const authTag = Buffer.from(authTagB64, "base64");
        const encrypted = Buffer.from(cipherB64, "base64");

        const decipher = createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([
            decipher.update(encrypted),
            decipher.final(),
        ]);
        return decrypted.toString("utf8");
    }

    maskAccountNumber(plainAccountNumber: string): {
        accountLast4: string;
        maskedAccountNumber: string;
    } {
        const trimmed = plainAccountNumber.replace(/\s+/g, "");
        const accountLast4 = trimmed.slice(-4);
        const maskCount = Math.max(4, trimmed.length - accountLast4.length);
        return {
            accountLast4,
            maskedAccountNumber: `${"*".repeat(maskCount)}${accountLast4}`,
        };
    }
}

