import { Router } from "express";
import { IAuthController } from "../interfaces/IAuthController.js";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";
import { IVerifyOtpController } from "../interfaces/IVerifyOtpController.js";
import { auth, csrfController, requestPasswordResetController, resetPasswordController, verifyPasswordResetOtpController } from '../../di/container.js'

export default function createAuthRoutes(
    authcontroller: IAuthController,
    verifyotpcontroller: IVerifyOtpController
) {

    const authRouter = Router();

    authRouter.get('/csrf-token', csrfController.issueToken)

    authRouter.post('/register', asyncHandler(authcontroller.register))

    authRouter.post('/login', asyncHandler(authcontroller.login))

    authRouter.post('/verifyotp', asyncHandler(verifyotpcontroller.execute))

    authRouter.post('/google', asyncHandler(authcontroller.googleLogin))

    authRouter.post('/resend', asyncHandler(authcontroller.resentOtp))

    authRouter.get('/me', auth, asyncHandler(authcontroller.getCurrentUser))

    authRouter.post('/logout', asyncHandler(authcontroller.logout))

    authRouter.post('/refresh', asyncHandler(authcontroller.refreshToken))

    authRouter.post('/forget-password', asyncHandler(requestPasswordResetController.execute))

    authRouter.post('/verify-reset-otp', asyncHandler(verifyPasswordResetOtpController.execute))

    authRouter.post('/reset-password' , asyncHandler(resetPasswordController.execute))

    authRouter.patch('/active-role', auth, asyncHandler(authcontroller.switchActiveRole))
    
    return authRouter

}





