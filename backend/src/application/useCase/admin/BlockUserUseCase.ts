import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { User } from "../../../domain/User/entities/User.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import {
    IBlockUserUseCase,
    type UserStatusActor,
} from "../../interfaces/admin/IBlockUserUseCase.js";
import type { ISocketSessionInvalidator } from "../../interfaces/ISocketSessionInvalidator.js";
import {
    assertCustomerAccountManageable,
    isValidUserObjectId,
} from "./customerAccountPolicy.js";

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

        if (!isValidUserObjectId(trimmedTargetId)) {
            throw new BadRequest("Invalid user ID format", "INVALID_USER_ID");
        }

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

        assertCustomerAccountManageable(user, actor);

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