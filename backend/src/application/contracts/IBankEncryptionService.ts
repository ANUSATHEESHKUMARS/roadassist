/**
 * Contract for encrypting, decrypting, and masking sensitive bank account numbers.
 */
export interface IBankEncryptionService {
    encrypt(plainAccountNumber: string): string;
    decrypt(encryptedPayload: string): string;
    maskAccountNumber(plainAccountNumber: string): {
        accountLast4: string;
        maskedAccountNumber: string;
    };
}

