import { IRegisterUserUseCase } from "../../application/interfaces/IRegisterUserUseCase.js";
import { Request, Response } from "express";
import { LoginUserDTO, RegisterUserDto } from "../../application/dtos/user.js";
import { IAuthController } from "../interfaces/IAuthController.js";
import { ILoginUserUserCase } from "../../application/interfaces/ILoginUserUserCase.js";
import { HttpStatusCode } from "../../application/enum/httpCodes.js";
import { IGoogleLoginUseCase } from "../../application/interfaces/IGoogleLoginUseCase.js";
import { CommonResponse } from "../../shared/types/CommonResponse.js";
import { ResendOtpDto } from "../../application/dtos/resentOtp.js";
import { IResendOtpUseCase } from "../../application/interfaces/IResendOtpUseCase.js";
import { ICookieService } from "../../application/contracts/ICookieService.js";
import { UnauthorizedError } from "../../shared/errors/UnauthorizedError.js";
import { GetCurrentUserUseCase } from "../../application/useCase/auth/GetCurrentUserUseCase.js";
import { IRefreshTokenUseCase } from "../../application/interfaces/IRefreshTokenUseCase.js";
import { ILogger } from "../../application/contracts/ILogger.js";
import { ISwitchActiveRoleUseCase } from "../../application/interfaces/ISwitchActiveRoleUseCase.js";
import { SwitchActiveRoleDto } from "../../application/dtos/SwitchActiveRoleDto.js";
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


export class AuthController implements IAuthController {
  constructor(private registerUserUseCase: IRegisterUserUseCase,
    private loginUserUseCase: ILoginUserUserCase,
    private googleLoginUseCase: IGoogleLoginUseCase,
    private resendOtpUseCase: IResendOtpUseCase,
    private cookieService: ICookieService,
    private getCurrentUserUseCase: GetCurrentUserUseCase,
    private refreshTokenUseCase: IRefreshTokenUseCase,
    private logger: ILogger,
    private switchActiveRoleUseCase: ISwitchActiveRoleUseCase
  ) { }

  register = async (req: Request, res: Response): Promise<void> => {

    const registerUserDto: RegisterUserDto = req.body;


    await this.registerUserUseCase.execute(registerUserDto);

    this.logger.info(`User registration succesful for email: ${registerUserDto.email}`)
    const response: CommonResponse = {
      success: true,
      message: "registration succes"
    }
    res.status(HttpStatusCode.CREATED).json(response)
  }

  login = async (req: Request, res: Response): Promise<void> => {


    const loginUserDto: LoginUserDTO = req.body

    const result = await this.loginUserUseCase.execute(loginUserDto)



    this.logger.info(
      `User login successful for email: ${loginUserDto.email}`
    );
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

    const response: CommonResponse = {
      success: true,
      message: "login success"
    }
    res.status(HttpStatusCode.OK).json(response)
  }

  googleLogin = async (req: Request, res: Response): Promise<void> => {

    const { idToken } = req.body;

    const result = await this.googleLoginUseCase.execute(idToken);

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

    const response: CommonResponse = {
      success: true,
      message: "login succes"
    }
    res.status(HttpStatusCode.OK).json(response)
  }
  resentOtp = async (req: Request, res: Response): Promise<void> => {
    const data: ResendOtpDto = req.body
    const response = await this.resendOtpUseCase.execute(data)
    res.status(HttpStatusCode.OK).json(response)
  }


  getCurrentUser = async (
    req: Request,
    res: Response
  ): Promise<void> => {

    if (!req.user) {
      throw new UnauthorizedError(
        "Authentication required",
        "AUTHENTICATION_REQUIRED"
      );
    }
    const currentUser = await this.getCurrentUserUseCase.execute(req.user!.userId);

    res.status(200).json({
      success: true,
      data: currentUser
    });
  };
  logout = async (req: Request, res: Response): Promise<void> => {
    const clearOptions = buildClearAuthCookieOptions();
    this.cookieService.clear(res, ACCESS_TOKEN_COOKIE_NAME, clearOptions);
    this.cookieService.clear(res, REFRESH_TOKEN_COOKIE_NAME, clearOptions);
    this.cookieService.clear(res, getPreAuthCsrfCookieName(), clearOptions);


    const response: CommonResponse = {
      success: true,
      message: "logout success"
    };
    res.status(HttpStatusCode.OK).json(response)
  }


  refreshToken = async (
    req: Request,
    res: Response
  ): Promise<void> => {

    const refreshToken = req.cookies.refreshToken;

    const accessToken =
      await this.refreshTokenUseCase.execute(refreshToken);

    const accessMaxAge = resolvePositiveCookieLifetimeMs(
      process.env.ACCESS_TOKEN_MAX_AGE,
      DEFAULT_ACCESS_TOKEN_MAX_AGE_MS,
      "ACCESS_TOKEN_MAX_AGE"
    );

    this.cookieService.setCookie(
      res,
      ACCESS_TOKEN_COOKIE_NAME,
      accessToken,
      buildAuthCookieOptions(accessMaxAge)
    );

    const response: CommonResponse = {
      success: true,
      message: "Access token refreshed successfully"
    };

    res.status(HttpStatusCode.OK).json(response);
  };

  switchActiveRole = async (
    req: Request,
    res: Response
  ): Promise<void> => {

    if (!req.user) {
      throw new UnauthorizedError(
        "Authentication required",
        "AUTHENTICATION_REQUIRED"
      );
    }

    const dto: SwitchActiveRoleDto = req.body;

    const updatedUser =
      await this.switchActiveRoleUseCase.execute(
        req.user.userId,
        dto
      );

    res.status(HttpStatusCode.OK).json({
      success: true,
      message: "Active role switched successfully",
      data: {
        userId: updatedUser.userId,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        roles: updatedUser.roles,
        activeRole: updatedUser.activeRole,
      },
    });
  };
}



