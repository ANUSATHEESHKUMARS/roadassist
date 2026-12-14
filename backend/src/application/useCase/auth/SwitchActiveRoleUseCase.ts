import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { User, UserRole } from "../../../domain/User/entities/User.js";
import { SwitchActiveRoleDto } from "../../dtos/SwitchActiveRoleDto.js";
import type { IAdminSubscriptionEntitlementService } from "../../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.ts";
import type { ISocketSessionInvalidator } from "../../interfaces/ISocketSessionInvalidator.js";
import { ISwitchActiveRoleUseCase } from "../../interfaces/ISwitchActiveRoleUseCase.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";

const allowedRoles: UserRole[] = [
    "user",
    "mechanic",
    "admin",
    "superadmin",
];

export class SwitchActiveRoleUseCase
    implements ISwitchActiveRoleUseCase {

    constructor(
        private readonly _userRepository: IUserRepository,
        private readonly _socketSessionInvalidator?: ISocketSessionInvalidator,
        private readonly _adminEntitlementService?: IAdminSubscriptionEntitlementService
    ) {}

    async execute(
        userId: string,
        dto: SwitchActiveRoleDto
    ): Promise<User> {

        const { activeRole } = dto;

        if (!allowedRoles.includes(activeRole)) {
            throw new ForbiddenError(
                "Invalid role requested",
                "INVALID_ROLE"
            );
        }

        const user = await this._userRepository.findById(userId);

        if (!user) {
            throw new ForbiddenError(
                "User account not found",
                "USER_NOT_FOUND"
            );
        }

        if (user.status !== "active") {
            throw new ForbiddenError(
                "Your account is blocked",
                "ACCOUNT_BLOCKED"
            );
        }

        if (!user.roles.includes(activeRole)) {
            throw new ForbiddenError(
                `You are not authorized to switch to ${activeRole}`,
                "ROLE_NOT_ASSIGNED"
            );
        }

        if (activeRole === "admin" && this._adminEntitlementService) {
            await this._adminEntitlementService.assertAdminEntitlement(userId);
        }

        const previousActiveRole = user.activeRole;

        const updatedUser =
            await this._userRepository.updateActiveRole(
                userId,
                activeRole
            );

        if (!updatedUser) {
            throw new ForbiddenError(
                "Unable to update active role",
                "ROLE_UPDATE_FAILED"
            );
        }

        if (
            previousActiveRole === "admin" &&
            updatedUser.activeRole !== "admin"
        ) {
            this._socketSessionInvalidator?.revokeAdminAccess(userId);
        }

        return updatedUser;
    }
}