


import { OtpPurpose } from "../../../domain/User/entities/Otp.js";
import { IOtpService } from "../../contracts/IOtpService.js";
import { ISendOtpUserUseCase } from "../../interfaces/ISendOtpuserUserCase.js";
import { Otp } from "../../../domain/User/entities/Otp.js";
import { IOtpRepository } from "../../../domain/repositories/IOtpRepository.js";
import { IEmailService } from "../../contracts/IEmailService.js";

export class SendOtpUseCase implements ISendOtpUserUseCase {
    
    constructor(private readonly _otpRepository: IOtpRepository,
         private readonly _otpService: IOtpService ,
          private _emailService : IEmailService     ) { }

    async execute( email: string, purpose: OtpPurpose): Promise<{ message: string }> {
        const otp = await this._otpService.generateOtp()
        const codeHash = await this._otpService.hashOtp(otp)
        const expiresAt = new Date(Date.now() + 1 * 60 * 1000)
        const otpEntity = new Otp(
            email,
            codeHash,
            purpose,
            expiresAt)
        await this._otpRepository.save(otpEntity)
        await this._emailService.sendOtp(email , otp)
    console.log("this is for generating" , otp)
     return {message : "successully sent otp..."}
    
    }
}