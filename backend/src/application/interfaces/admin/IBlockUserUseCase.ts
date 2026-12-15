import { User, UserRole } from "../../../domain/User/entities/User.js";

export interface UserStatusActor {
    userId: string;
    activeRole: UserRole;
}

export interface IBlockUserUseCase{
    execute(userId:string, actor?: UserStatusActor):Promise<User>
}