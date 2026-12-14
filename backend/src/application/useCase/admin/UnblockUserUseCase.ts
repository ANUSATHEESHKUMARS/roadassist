import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { User } from "../../../domain/User/entities/User.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { UserStatusActor } from "../../interfaces/admin/IBlockUserUseCase.js";
import { IUnblockUserUseCase } from "../../interfaces/admin/IUnblockuserUseCase.js";

export class UnblockUserUseCase implements IUnblockUserUseCase{
    constructor(private userRepository : IUserRepository){}

    async execute(userId: string, actor?: UserStatusActor): Promise<User> {
        if(!userId || !userId.trim()){
            throw new ConflictError("User id not found" , "USER_ID_NOT_FOUND")
        }
        const trimmedTargetId = userId.trim();
        const user = await this.userRepository.findById(trimmedTargetId)
        if(!user){
            throw new UnauthorizedError('User not found in db', "USER_NOT_FOUND")
        }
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
        if(user.status === 'active'){
            throw new ConflictError("User is alredy active","CANT_BLOCK_USER")
        }
        
        const updatedUser = await this.userRepository.updateStatus(trimmedTargetId , "active")

       if(!updatedUser){
        throw new ConflictError("cant update user status", "CANT_CHANGE_USER_STATUS")
       }
       return updatedUser
    }
}