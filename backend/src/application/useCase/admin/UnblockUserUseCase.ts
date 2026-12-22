import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { User } from "../../../domain/User/entities/User.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { UserStatusActor } from "../../interfaces/admin/IBlockUserUseCase.js";
import { IUnblockUserUseCase } from "../../interfaces/admin/IUnblockuserUseCase.js";
import {
    assertCustomerAccountManageable,
    isValidUserObjectId,
} from "./customerAccountPolicy.js";

export class UnblockUserUseCase implements IUnblockUserUseCase{
    constructor(private userRepository : IUserRepository){}

    async execute(userId: string, actor?: UserStatusActor): Promise<User> {
        if(!userId || !userId.trim()){
            throw new ConflictError("User id not found" , "USER_ID_NOT_FOUND")
        }
        const trimmedTargetId = userId.trim();
        if (!isValidUserObjectId(trimmedTargetId)) {
            throw new BadRequest("Invalid user ID format", "INVALID_USER_ID");
        }
        const user = await this.userRepository.findById(trimmedTargetId)
        if(!user){
            throw new NotfoundError('User not found', "USER_NOT_FOUND")
        }
        assertCustomerAccountManageable(user, actor);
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