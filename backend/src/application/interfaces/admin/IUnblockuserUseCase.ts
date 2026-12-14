import { User } from "../../../domain/User/entities/User.js";
import type { UserStatusActor } from "./IBlockUserUseCase.js";

export interface IUnblockUserUseCase {
    execute(userId : string, actor?: UserStatusActor):Promise<User>
}