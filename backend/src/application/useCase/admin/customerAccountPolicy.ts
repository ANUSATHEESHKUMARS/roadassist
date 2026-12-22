import { User } from "../../../domain/User/entities/User.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import type { UserStatusActor } from "../../interfaces/admin/IBlockUserUseCase.js";

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

export function isValidUserObjectId(userId: string): boolean {
    return OBJECT_ID_PATTERN.test(userId);
}

export function isNormalCustomerAccount(user: User): boolean {
    const hasExcludedRole = user.roles.some(
        (role) =>
            role === "admin" || role === "superadmin" || role === "mechanic"
    );

    return (
        user.roles.includes("user") &&
        !hasExcludedRole &&
        user.activeRole === "user"
    );
}

export function assertCustomerAccountManageable(
    user: User,
    actor?: UserStatusActor
): void {
    if (
        user.roles.includes("superadmin") ||
        user.activeRole === "superadmin"
    ) {
        throw new ForbiddenError(
            "Super Admin accounts cannot be modified",
            "PROTECTED_ACCOUNT"
        );
    }

    if (
        actor &&
        actor.activeRole !== "superadmin" &&
        (user.roles.includes("admin") || user.activeRole === "admin")
    ) {
        throw new ForbiddenError(
            "Admins cannot modify other admin accounts",
            "ADMIN_TARGET_FORBIDDEN"
        );
    }

    if (!isNormalCustomerAccount(user)) {
        throw new ForbiddenError(
            "Only normal customer accounts can be managed from this endpoint",
            "NON_CUSTOMER_TARGET_FORBIDDEN"
        );
    }
}

