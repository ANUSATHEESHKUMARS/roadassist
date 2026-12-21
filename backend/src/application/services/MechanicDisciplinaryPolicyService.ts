import { SUSPENSION_DURATION_MS } from "../constants/complaintConfig.js";
import type {
    DisciplinaryAction,
    MechanicOperationalStatus,
} from "../../domain/complaint/ComplaintTypes.js";

export interface EvaluatedDisciplinaryAction {
    violationNumber: number;
    action: DisciplinaryAction;
    nextOperationalStatus: MechanicOperationalStatus;
    suspensionStartedAt?: Date;
    suspensionEndsAt?: Date;
    bannedAt?: Date;
    consequenceDescription: string;
}

export interface CurrentMechanicDisciplinaryState {
    operationalStatus?: MechanicOperationalStatus;
    violationCount?: number;
    suspendedAt?: Date;
    suspendedUntil?: Date;
    bannedAt?: Date;
}

/**
 * Deterministic implementation of RoadAssist's approved 4-stage disciplinary policy:
 * 1st verified violation -> first_warning (remains active unless already suspended/banned)
 * 2nd verified violation -> final_warning (remains active unless already suspended/banned)
 * 3rd verified violation -> suspension (30 days)
 * 4th+ verified violation -> permanent_ban
 */
export class MechanicDisciplinaryPolicyService {
    static calculateSuspensionEnd(startedAt: Date): Date {
        return new Date(startedAt.getTime() + SUSPENSION_DURATION_MS);
    }

    static getActionForViolationNumber(
        violationNumber: number
    ): DisciplinaryAction {
        if (!Number.isInteger(violationNumber) || violationNumber < 1) {
            throw new Error(
                `Invalid verified violation number: ${violationNumber}`
            );
        }
        if (violationNumber === 1) {
            return "first_warning";
        }
        if (violationNumber === 2) {
            return "final_warning";
        }
        if (violationNumber === 3) {
            return "suspension";
        }
        return "permanent_ban";
    }

    static describeConsequence(action: DisciplinaryAction): string {
        switch (action) {
            case "first_warning":
                return "This action will issue the mechanic's first warning.";
            case "final_warning":
                return "This action will issue the mechanic's final warning.";
            case "suspension":
                return "This action will suspend the mechanic for 30 days.";
            case "permanent_ban":
                return "This action will permanently ban the mechanic from providing RoadAssist services.";
        }
    }

    static evaluateNextViolation(
        current: CurrentMechanicDisciplinaryState,
        now: Date = new Date()
    ): EvaluatedDisciplinaryAction {
        const currentCount =
            typeof current.violationCount === "number" &&
            Number.isFinite(current.violationCount) &&
            current.violationCount >= 0
                ? Math.floor(current.violationCount)
                : 0;

        const nextCount = currentCount + 1;
        const action = this.getActionForViolationNumber(nextCount);

        return this.resolveStateTransition(nextCount, action, current, now);
    }

    static evaluateForCommittedViolationCount(
        committedViolationCount: number,
        previousState: CurrentMechanicDisciplinaryState,
        now: Date = new Date()
    ): EvaluatedDisciplinaryAction {
        const action = this.getActionForViolationNumber(committedViolationCount);
        return this.resolveStateTransition(
            committedViolationCount,
            action,
            previousState,
            now
        );
    }

    private static resolveStateTransition(
        violationNumber: number,
        action: DisciplinaryAction,
        current: CurrentMechanicDisciplinaryState,
        now: Date
    ): EvaluatedDisciplinaryAction {
        const existingStatus = current.operationalStatus ?? "active";

        // A permanent ban can never be downgraded by any subsequent action
        if (existingStatus === "banned") {
            return {
                violationNumber,
                action,
                nextOperationalStatus: "banned",
                bannedAt: current.bannedAt ?? now,
                consequenceDescription: this.describeConsequence(action),
            };
        }

        if (action === "permanent_ban") {
            return {
                violationNumber,
                action,
                nextOperationalStatus: "banned",
                bannedAt: now,
                consequenceDescription: this.describeConsequence(action),
            };
        }

        if (action === "suspension") {
            const suspensionStartedAt = now;
            const suspensionEndsAt =
                this.calculateSuspensionEnd(suspensionStartedAt);
            return {
                violationNumber,
                action,
                nextOperationalStatus: "suspended",
                suspensionStartedAt,
                suspensionEndsAt,
                consequenceDescription: this.describeConsequence(action),
            };
        }

        // Preserve any active unexpired suspension if somehow a prior warning is recorded
        if (
            existingStatus === "suspended" &&
            current.suspendedUntil instanceof Date &&
            current.suspendedUntil.getTime() > now.getTime()
        ) {
            return {
                violationNumber,
                action,
                nextOperationalStatus: "suspended",
                ...(current.suspendedAt
                    ? { suspensionStartedAt: current.suspendedAt }
                    : {}),
                suspensionEndsAt: current.suspendedUntil,
                consequenceDescription: this.describeConsequence(action),
            };
        }

        return {
            violationNumber,
            action,
            nextOperationalStatus: "active",
            consequenceDescription: this.describeConsequence(action),
        };
    }
}

