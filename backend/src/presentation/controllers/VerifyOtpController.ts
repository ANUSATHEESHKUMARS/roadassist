import { Request, Response } from "express";
import { IVerifyOtpController } from "../interfaces/IVerifyOtpController.ts";
import { IVerifyOtpUseCase } from "../../application/interfaces/IVerifyOtp.ts";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import { otpDto } from "../../application/dtos/otp.ts";
import { ICookieService } from "../../application/contracts/ICookieService.ts";
import {
    ACCESS_TOKEN_COOKIE_NAME,
    DEFAULT_ACCESS_TOKEN_MAX_AGE_MS,
    DEFAULT_REFRESH_TOKEN_MAX_AGE_MS,
    REFRESH_TOKEN_COOKIE_NAME,
    buildAuthCookieOptions,
    buildClearAuthCookieOptions,
    getPreAuthCsrfCookieName,
    resolvePositiveCookieLifetimeMs,
} from "../../application/constants/cookieConfig.ts";

export class VerifyOtpController implements IVerifyOtpController {
    constructor(private verifyuseCase: IVerifyOtpUseCase,
        private cookieService: ICookieService) { }

    execute = async (req: Request, res: Response): Promise<void> => {
        const otpDto: otpDto = req.body
        const result = await this.verifyuseCase.verify(otpDto)
        const accessMaxAge = resolvePositiveCookieLifetimeMs(
            process.env.ACCESS_TOKEN_MAX_AGE,
            DEFAULT_ACCESS_TOKEN_MAX_AGE_MS,
            "ACCESS_TOKEN_MAX_AGE"
        );
        const refreshMaxAge = resolvePositiveCookieLifetimeMs(
            process.env.REFRESH_TOKEN_MAX_AGE,
            DEFAULT_REFRESH_TOKEN_MAX_AGE_MS,
            "REFRESH_TOKEN_MAX_AGE"
        );

        this.cookieService.setCookie(
            res,
            ACCESS_TOKEN_COOKIE_NAME,
            result.accessToken,
            buildAuthCookieOptions(accessMaxAge)
        );

        this.cookieService.setCookie(
            res,
            REFRESH_TOKEN_COOKIE_NAME,
            result.refreshToken,
            buildAuthCookieOptions(refreshMaxAge)
        );

        this.cookieService.clear(
            res,
            getPreAuthCsrfCookieName(),
            buildClearAuthCookieOptions()
        );
        res.status(HttpStatusCode.OK).json({
            succes: true,
            message: result.message,

        })
    }
}