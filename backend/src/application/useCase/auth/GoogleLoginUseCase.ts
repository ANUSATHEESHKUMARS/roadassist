import crypto from "node:crypto";
import { IGoogleAuthService } from "../../contracts/IGoogleAuthService.js";
import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { ITokenService } from "../../contracts/ITokenService.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { IGoogleLoginUseCase } from "../../interfaces/IGoogleLoginUseCase.js";


export class GoogleLoginUseCase implements IGoogleLoginUseCase {

    constructor(
        private readonly _googleAuthService: IGoogleAuthService,
        private readonly _userRepository: IUserRepository,
        private readonly _tokenService: ITokenService
    ) {}

    async execute(idToken: string): Promise<{
        accessToken: string;
        refreshToken: string;
    }> {

        const googleUser =
            await this._googleAuthService.verifyIdToken(idToken);

        if (!googleUser.emailVerified) {
            throw new UnauthorizedError(
                "Google email is not verified",
                "GOOGLE_EMAIL_NOT_VERIFIED"
            );
        }

        let user =
            await this._userRepository.findbyemail(
                googleUser.email
            );

        if (!user) {
            user =
                await this._userRepository.createGoogleUser({
                    fullName: googleUser.fullName,
                    email: googleUser.email,
                    googleId: googleUser.googleId
                });
        }

        if (user.status !== "active") {
            throw new ForbiddenError(
                "Your account has been blocked. Please contact support.",
                "ACCOUNT_BLOCKED"
            );
        }

        if (
            !user.roles.length ||
            !user.roles.includes(user.activeRole)
        ) {
            throw new ForbiddenError(
                "Invalid account role configuration",
                "INVALID_ROLE_CONFIGURATION"
            );
        }

        const sid = crypto.randomBytes(32).toString("base64url");

        const accessToken =
            this._tokenService.generateAccessToken({
                userId: user.userId!,
                email: user.email,
                roles: user.roles,
                activeRole:user.activeRole,
                sid
            });

        const refreshToken =
            this._tokenService.generateRefreshToken({
                userId: user.userId!,
                sid
            });

        return {
            accessToken,
            refreshToken
        };
    }
}