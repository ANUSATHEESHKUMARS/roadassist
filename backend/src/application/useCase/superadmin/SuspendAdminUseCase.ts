import type { IAdminSubscriptionPaymentRepository } from "../../../domain/repositories/IAdminSubscriptionPaymentRepository.ts";
import type { IAdminSubscriptionRepository } from "../../../domain/repositories/IAdminSubscriptionRepository.ts";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { UserRole } from "../../../domain/User/entities/User.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { SuperAdminAdminActionResponseDTO } from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";
import type { IAdminSubscriptionEntitlementService } from "../../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import type { ISocketSessionInvalidator } from "../../interfaces/ISocketSessionInvalidator.js";
import type { ISuspendAdminUseCase } from "../../interfaces/superadmin/ISuperAdminSubscriptionUseCases.ts";
import { SuperAdminSubscriptionMapper } from "../../mappers/SuperAdminSubscriptionMapper.ts";
import { assertSuperAdminReviewerAccount } from "../../validators/SuperAdminApplicationValidator.ts";
import {
    validateAdminSuspensionActionInput,
    validateSuperAdminTargetId,
} from "../../validators/SuperAdminSubscriptionValidator.ts";

const RECENT_PAYMENTS_LIMIT = 10;

export class SuspendAdminUseCase implements ISuspendAdminUseCase {
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly subscriptionRepository: IAdminSubscriptionRepository,
        private readonly paymentRepository: IAdminSubscriptionPaymentRepository,
        private readonly entitlementService: IAdminSubscriptionEntitlementService,
        private readonly socketSessionInvalidator?: ISocketSessionInvalidator
    ) {}

    async execute(
        actorUserId: string,
        rawTargetUserId: string,
        rawInput: unknown
    ): Promise<SuperAdminAdminActionResponseDTO> {
        const actor = await this.userRepository.findById(actorUserId);
        const reviewer = assertSuperAdminReviewerAccount(actor);

        const targetUserId = validateSuperAdminTargetId(
            rawTargetUserId,
            "Admin user ID",
            "INVALID_ADMIN_ID"
        );

        if (reviewer.userId === targetUserId) {
            throw new ForbiddenError(
                "You cannot suspend your own Admin access",
                "SELF_ADMIN_SUSPENSION_NOT_ALLOWED"
            );
        }

        const { reason } = validateAdminSuspensionActionInput(rawInput, "suspend");

        const targetUser = await this.userRepository.findById(targetUserId);
        if (!targetUser || !targetUser.roles.includes("admin")) {
            throw new NotfoundError("Admin account not found", "ADMIN_NOT_FOUND");
        }

        if (
            targetUser.roles.includes("superadmin") ||
            targetUser.activeRole === "superadmin"
        ) {
            throw new ForbiddenError(
                "Super Admin accounts cannot be suspended from Admin access",
                "PROTECTED_SUPERADMIN_ACCOUNT"
            );
        }

        if (targetUser.adminSuspended) {
            throw new ConflictError(
                "Admin access is already suspended",
                "ADMIN_ALREADY_SUSPENDED"
            );
        }

        if (!this.userRepository.suspendAdminAccess) {
            throw new Error("User repository suspendAdminAccess is not configured");
        }

        let fallbackActiveRole: UserRole | undefined;
        if (targetUser.activeRole === "admin") {
            if (targetUser.roles.includes("user")) {
                fallbackActiveRole = "user";
            } else if (targetUser.roles.includes("mechanic")) {
                fallbackActiveRole = "mechanic";
            }
        }

        const now = new Date();
        const updatedUser = await this.userRepository.suspendAdminAccess({
            userId: targetUserId,
            reason,
            actorId: reviewer.userId!,
            now,
            ...(fallbackActiveRole !== undefined ? { fallbackActiveRole } : {}),
        });

        if (!updatedUser) {
            throw new ConflictError(
                "Admin suspension state changed concurrently; please refresh and retry",
                "ADMIN_SUSPENSION_CONFLICT"
            );
        }

        let socketAccessRevoked = false;
        if (this.socketSessionInvalidator) {
            this.socketSessionInvalidator.revokeAdminAccess(targetUserId);
            socketAccessRevoked = true;
        }

        const [subscription, paymentHistory] = await Promise.all([
            this.subscriptionRepository.findByUserId(targetUserId),
            this.paymentRepository.findHistoryByUserId(
                targetUserId,
                1,
                RECENT_PAYMENTS_LIMIT
            ),
        ]);

        const entitlement =
            this.entitlementService.evaluateWithResolvedSubscription(
                updatedUser,
                subscription,
                now
            );

        return {
            admin: SuperAdminSubscriptionMapper.toAdminDetailDto(
                updatedUser,
                subscription,
                entitlement,
                paymentHistory.payments,
                now
            ),
            activeRoleFallbackApplied: Boolean(fallbackActiveRole),
            socketAccessRevoked,
        };
    }
}

