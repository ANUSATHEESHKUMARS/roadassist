import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IGetCurrentUserUseCase } from "../../interfaces/IGetCurrentUserUseCase.js";

export class GetCurrentUserUseCase implements IGetCurrentUserUseCase {
    constructor(private _userRepository: IUserRepository) { }
    async execute(userId: string) {
        const user = await this._userRepository.findById(userId);

        if (!user) {
            throw new NotfoundError("User not found");
        }

        return {
            userId: user.userId!,
            fullName: user.fullName,
            email: user.email,
            roles: user.roles,
            activeRole:user.activeRole
        };
    }
}
