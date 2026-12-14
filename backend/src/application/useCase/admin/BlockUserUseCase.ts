import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { User } from "../../../domain/User/entities/User.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import {
    IBlockUserUseCase,
    type UserStatusActor,
} from "../../interfaces/admin/IBlockUserUseCase.js";
import type { ISocketSessionInvalidator } from "../../interfaces/ISocketSessionInvalidator.js";

export class BlockUserUseCase implements IBlockUserUseCase{
    constructor(
        private readonly userRepository :IUserRepository,
        private readonly socketSessionInvalidator?: ISocketSessionInvalidator
    ){}

    async execute(userId: string, actor?: UserStatusActor): Promise<User> {
        if(!userId || !userId.trim()){
            throw new ConflictError("User Id is required",
                "USER_ID_REQUIRED"
            )
        }
        const trimmedTargetId = userId.trim();

        if (actor && actor.userId === trimmedTargetId) {
            throw new ConflictError(
                "You cannot block your own account",
                "SELF_BLOCK_NOT_ALLOWED"
            );
        }

        const user = await this.userRepository.findById(trimmedTargetId)

        if(!user){
            throw new NotfoundError('User not found',"USER_NOT_FOUND")
        }

        if (
            user.roles.includes("superadmin") ||
            user.activeRole === "superadmin"
        ) {
            throw new ForbiddenError(
                "Super Admin accounts cannot be blocked",
                "PROTECTED_ACCOUNT"
            );
        }

        if (
            actor &&
            actor.activeRole !== "superadmin" &&
            (user.roles.includes("admin") || user.activeRole === "admin")
        ) {
            throw new ForbiddenError(
                "Admins cannot block other admin accounts",
                "ADMIN_TARGET_FORBIDDEN"
            );
        }

        if(user.status === "blocked" ){
            throw new ConflictError('User is alredy blocked',"USER_ALREDY_BLOCKED")
        }
       
        const updatedUser = await this.userRepository.updateStatus(trimmedTargetId, "blocked")

        if(!updatedUser){
            throw new ConflictError("Failed to block user","CANT_BLOCK_USER")
        }

        this.socketSessionInvalidator?.disconnectUser(trimmedTargetId);

        return updatedUser
    }
}