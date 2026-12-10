import { IOtpRepository } from "../../../domain/repositories/IOtpRepository.js";
import { IPendingRegistrationRepository } from "../../../domain/repositories/IPendingRegistration.js";
import { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import { Otp } from "../../../domain/User/entities/Otp.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { IEmailService } from "../../contracts/IEmailService.js";
import { IOtpService } from "../../contracts/IOtpService.js";
import { ResendOtpDto } from "../../dtos/resentOtp.js";
import { IResendOtpUseCase } from "../../interfaces/IResendOtpUseCase.js";

export class ResentOtpUseCase implements IResendOtpUseCase{
    constructor(private readonly _otpRepository : IOtpRepository,
        private readonly _otpService : IOtpService,
        private readonly _emailService : IEmailService,
        private readonly _pendinRegistrationRepository : IPendingRegistrationRepository
    ){}
   async execute(data: ResendOtpDto): Promise<{ message: string; }> {
     const {email , purpose} = data;
    
     const pendingRegistration = await this._pendinRegistrationRepository.findByEmail(email)

     if(!pendingRegistration){
        throw new NotfoundError("Pending registration not found" , "PENDING_REGISTRATION_NOT_FOUND")
     }
        await this._otpRepository.invalidateOtp(email, purpose);
        const otp = await this._otpService.generateOtp()
        const codeHash = await this._otpService.hashOtp(otp)
        const expiresAt = new Date(Date.now() + 60 * 1000)
        const otpEntity = new Otp(
            
            email,
            codeHash,
            purpose,
            expiresAt
        )
        await this._otpRepository.save(otpEntity)
        await this._emailService.sendOtp(email,otp)

        return {
            message : "OTP resent succesfully"
        }
    }
}