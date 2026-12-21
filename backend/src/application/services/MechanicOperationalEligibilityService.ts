import type { MechanicOperationalStatus } from "../../domain/complaint/ComplaintTypes.js";
import type { MechanicApplication } from "../../domain/User/entities/MechanicApplication.js";

export interface EffectiveMechanicOperationalState {
    effectiveStatus: MechanicOperationalStatus;
    storedStatus: MechanicOperationalStatus;
    violationCount: number;
    eligibleForNewWork: boolean;
    reasonCode?:
        | "MECHANIC_SUSPENDED"
        | "MECHANIC_PERMANENTLY_BANNED"
        | "INVALID_SUSPENSION_RECORD";
    reasonMessage?: string;
    suspensionExpired: boolean;
    suspendedAt?: Date;
    suspendedUntil?: Date;
    remainingSuspensionMs?: number;
    bannedAt?: Date;
    disciplinaryReason?: string;
}

/**
 * Centralized evaluator for mechanic operational status with fail-closed
 * validation of malformed suspension records and lazy timestamp expiry.
 */
export class MechanicOperationalEligibilityService {
    static evaluate(
        application:
            | Pick<
                  MechanicApplication,
                  | "operationalStatus"
                  | "violationCount"
                  | "suspendedAt"
                  | "suspendedUntil"
                  | "bannedAt"
                  | "disciplinaryReason"
              >
            | null
            | undefined,
        now: Date = new Date()
    ): EffectiveMechanicOperationalState {
        if (!application) {
            return {
                effectiveStatus: "active",
                storedStatus: "active",
                violationCount: 0,
                eligibleForNewWork: false,
                suspensionExpired: false,
            };
        }

        const storedStatus: MechanicOperationalStatus =
            application.operationalStatus ?? "active";
        const violationCount =
            typeof application.violationCount === "number" &&
            Number.isFinite(application.violationCount) &&
            application.violationCount >= 0
                ? Math.floor(application.violationCount)
                : 0;

        if (storedStatus === "banned") {
            return {
                effectiveStatus: "banned",
                storedStatus,
                violationCount,
                eligibleForNewWork: false,
                reasonCode: "MECHANIC_PERMANENTLY_BANNED",
                reasonMessage:
                    "Your mechanic service access has been permanently banned following four verified violations.",
                suspensionExpired: false,
                ...(application.bannedAt !== undefined
                    ? { bannedAt: application.bannedAt }
                    : {}),
                ...(application.disciplinaryReason !== undefined
                    ? { disciplinaryReason: application.disciplinaryReason }
                    : {}),
            };
        }

        if (storedStatus === "suspended") {
            const suspendedUntil = application.suspendedUntil;
            const hasValidUntil =
                suspendedUntil instanceof Date &&
                !Number.isNaN(suspendedUntil.getTime());

            // Fail closed on malformed suspension records without a valid suspendedUntil date
            if (!hasValidUntil) {
                return {
                    effectiveStatus: "suspended",
                    storedStatus,
                    violationCount,
                    eligibleForNewWork: false,
                    reasonCode: "INVALID_SUSPENSION_RECORD",
                    reasonMessage:
                        "Mechanic operational suspension record is incomplete and requires administrator review.",
                    suspensionExpired: false,
                    ...(application.suspendedAt !== undefined
                        ? { suspendedAt: application.suspendedAt }
                        : {}),
                    ...(application.disciplinaryReason !== undefined
                        ? { disciplinaryReason: application.disciplinaryReason }
                        : {}),
                };
            }

            const remainingMs = suspendedUntil.getTime() - now.getTime();
            if (remainingMs > 0) {
                return {
                    effectiveStatus: "suspended",
                    storedStatus,
                    violationCount,
                    eligibleForNewWork: false,
                    reasonCode: "MECHANIC_SUSPENDED",
                    reasonMessage:
                        "Mechanic services are temporarily suspended due to verified disciplinary violations.",
                    suspensionExpired: false,
                    ...(application.suspendedAt !== undefined
                        ? { suspendedAt: application.suspendedAt }
                        : {}),
                    suspendedUntil,
                    remainingSuspensionMs: remainingMs,
                    ...(application.disciplinaryReason !== undefined
                        ? { disciplinaryReason: application.disciplinaryReason }
                        : {}),
                };
            }

            // Timestamp has passed: eligible again, preserving historical violation count & suspension record
            return {
                effectiveStatus: "active",
                storedStatus,
                violationCount,
                eligibleForNewWork: true,
                suspensionExpired: true,
                ...(application.suspendedAt !== undefined
                    ? { suspendedAt: application.suspendedAt }
                    : {}),
                suspendedUntil,
                remainingSuspensionMs: 0,
                ...(application.disciplinaryReason !== undefined
                    ? { disciplinaryReason: application.disciplinaryReason }
                    : {}),
            };
        }

        return {
            effectiveStatus: "active",
            storedStatus: "active",
            violationCount,
            eligibleForNewWork: true,
            suspensionExpired: false,
            ...(application.disciplinaryReason !== undefined
                ? { disciplinaryReason: application.disciplinaryReason }
                : {}),
        };
    }

    static isEligible(
        application:
            | Pick<
                  MechanicApplication,
                  | "operationalStatus"
                  | "violationCount"
                  | "suspendedAt"
                  | "suspendedUntil"
                  | "bannedAt"
                  | "disciplinaryReason"
              >
            | null
            | undefined,
        now: Date = new Date()
    ): boolean {
        return this.evaluate(application, now).eligibleForNewWork;
    }
}
