import { LoginUserUseCase } from "../application/useCase/auth/LoginUserUseCase.js";
import { AdminJobController } from "../presentation/controllers/admin/AdminJobController.js";
import { ReviewMechanicDocumentController } from "../presentation/controllers/admin/ReviewMechanicDocumentController.js";
import { ReviewMechanicDocumentUseCase } from "../application/useCase/admin/ReviewMechanicDocumentUseCase.js";
import { GetMechanicApplicationDocumentUrlUseCase } from "../application/useCase/mechanic/GetMechanicApplicationDocumentUrlUseCase.js";
import { MechanicCategoryLookupService } from "../application/services/MechanicCategoryLookupService.js";
import {
    GetAdminEmergencyLiveLocationUseCase,
    GetAdminEmergencyServiceReportUseCase,
    GetAdminJobDetailsUseCase,
    GetAdminJobOverviewStatsUseCase,
    GetAdminJobsUseCase,
} from "../application/useCase/admin/AdminJobMonitoringUseCases.js";
import { MongoAdminJobMonitoringRepository } from "../infrastructure/repositories/admin/MongoAdminJobMonitoringRepository.js";
import { SocketAdminJobMonitorNotifier } from "../infrastructure/services/SocketAdminJobMonitorNotifier.js";
import { RegisterUserUseCase } from "../application/useCase/auth/RegisterUserUseCase.js";
import { SendOtpUseCase } from "../application/useCase/auth/SendOtpUseCase.js";
import { VerifyOtpUseCase } from "../application/useCase/auth/VerifyOtpUseCase.js";
import { RegisterUserValidator } from "../application/validators/RegisterUserValidator.js";
import { MongoOtpRepository } from "../infrastructure/repositories/MongoOtpRepository.js";
import { MongoUserRepository } from "../infrastructure/repositories/MongoUserRepository.js";
import { BcryptPasswordHasher } from "../infrastructure/services/BcryptPasswordHasher.js";
import { OtpService } from "../infrastructure/services/OtpService.js";
import { AuthController } from "../presentation/controllers/AuthController.js";
import { VerifyOtpController } from "../presentation/controllers/VerifyOtpController.js";
import { JwtTokenService } from "../infrastructure/services/JwtTokenService.js";
import { VehicleRepostory } from "../infrastructure/repositories/MongoVehicleRepostory.js";
import { CreateVehicleUseCase } from "../application/useCase/vehicle/CreateVehicleUseCase.js";
import { PaymentRepository } from "../infrastructure/repositories/PaymentRepository.js";
import { RazorpayService } from "../infrastructure/services/razorpay/RazorpayService.js";
import { DiscoverAvailableMechanicsUseCase } from "../application/useCase/booking/DiscoverAvailableMechanicsUseCase.js";
import { CreateBookingReservationUseCase } from "../application/useCase/booking/CreateBookingReservationUseCase.js";
import { CreatePaymentOrderUseCase } from "../application/useCase/booking/CreatePaymentOrderUseCase.js";
import { PaymentSettlementHelper } from "../application/useCase/booking/PaymentSettlementHelper.js";
import { VerifyPaymentUseCase } from "../application/useCase/booking/VerifyPaymentUseCase.js";
import { HandlePaymentWebhookUseCase } from "../application/useCase/booking/HandlePaymentWebhookUseCase.js";
import { GetBookingStatusUseCase } from "../application/useCase/booking/GetBookingStatusUseCase.js";
import { GetBookingDetailsUseCase } from "../application/useCase/booking/GetBookingDetailsUseCase.js";
import { GetMyBookingsUseCase } from "../application/useCase/booking/GetMyBookingsUseCase.js";
import { GetMechanicBookingsUseCase } from "../application/useCase/booking/GetMechanicBookingsUseCase.js";
import { StartMechanicBookingUseCase } from "../application/useCase/booking/StartMechanicBookingUseCase.js";
import { CompleteMechanicBookingUseCase } from "../application/useCase/booking/CompleteMechanicBookingUseCase.js";
import { DiscoverMechanicsController } from "../presentation/controllers/Booking/DiscoverMechanicsController.js";
import { CreateReservationController } from "../presentation/controllers/Booking/CreateReservationController.js";
import { CreatePaymentOrderController } from "../presentation/controllers/Booking/CreatePaymentOrderController.js";
import { VerifyPaymentController } from "../presentation/controllers/Booking/VerifyPaymentController.js";
import { BookingStatusController } from "../presentation/controllers/Booking/BookingStatusController.js";
import { GetMyBookingsController } from "../presentation/controllers/Booking/GetMyBookingsController.js";
import { MechanicBookingController } from "../presentation/controllers/Booking/MechanicBookingController.js";
import { RazorpayWebhookController } from "../presentation/controllers/Booking/RazorpayWebhookController.js";
import { CreateVehicleController } from "../presentation/controllers/vehicleController/CreateVehicleController.js";
import { authMiddleware } from "../presentation/middlewares/authMiddleware.js";
import { GetVehilceUseCase } from "../application/useCase/vehicle/GetVehicle.js";
import { GetVehicleByIdUseCase } from "../application/useCase/vehicle/GetVehicleByIdUseCase.js";
import { UpdateVehicleUseCase } from "../application/useCase/vehicle/UpdatevehicleUseCase.js";
import { DeleteVehicleUseCase } from "../application/useCase/vehicle/DeleteVehicleUseCase.js";
import { EmailService } from "../infrastructure/services/EmailService.js";
import { GetUserUseCase } from "../application/useCase/admin/GetUserUseCase.js";
import { AdminController } from "../presentation/controllers/admin/AdminController.js";
import { GoogleAuthService } from "../infrastructure/services/GoogleAuthService.js";
import { GoogleLoginUseCase } from "../application/useCase/auth/GoogleLoginUseCase.js";
import { ResentOtpUseCase } from "../application/useCase/auth/ResendOtpUseCase.js";
import { RedisPendingRegistrationRepository } from "../infrastructure/repositories/RedisPendingRegistrationRepository.js";
import { CookieService } from "../infrastructure/services/CookieService.js";
import { VehicleValidator } from "../application/validators/VehicleValidator.js";
import { GetCurrentUserUseCase } from "../application/useCase/auth/GetCurrentUserUseCase.js";
import { Logger } from "../infrastructure/logger/logger.js";
import { MongoAdminUserRepository } from "../infrastructure/repositories/MongoAdminUserRepository.js";
import { GetAdminUseCase } from "../application/useCase/superadmin/GetAdminUseCase.js";
import { SuperAdminController } from "../presentation/controllers/superadmin/SuperAdminController.js";
import { MongoSuperAdminRepository } from "../infrastructure/repositories/MongoSuperAdminRepository.js";
import { S3StorageService } from "../infrastructure/services/s3/s3StorageService.js";
import { RefreshTokenUseCase } from "../application/useCase/RefreshTokenUseCase.js";
import { MediaRepository } from "../infrastructure/repositories/MediaRepository.js";
import { UploadMediaUseCase } from "../application/useCase/media/UploadMediaUseCase.js";
import { UploadMediaController } from "../presentation/controllers/UploadMediaController.js";
import { GetMediaUseCase } from "../application/useCase/admin/GetMediaUseCase.js";
import { DeleteMediaUseCase } from "../application/useCase/admin/DeleteMediaUseCase.js";
import { MongoMechanicApplicaitonRepository } from "../infrastructure/repositories/MongoMechanicApplicationRepository.js";
import { MechanicApplicationValidator } from "../application/validators/MechanicApplicationValidaor.js";
import { SaveMechanicDraftUseCase } from "../application/useCase/mechanic/SaveMechanicApplicaitonDraftuseCase.js";
import { MechanicApplicationController } from "../presentation/controllers/mechanic/SaveMechanicDraftController.js";
import { SubmitMechanicApplicationUseCase } from "../application/useCase/mechanic/SubmitMechanicApplicationUseCase.js";
import { GetMechanicApplicationUseCase } from "../application/useCase/mechanic/GetMechanicApplicationUseCase.js";
import { GetMyMechanicApplicationUseCase } from "../application/useCase/mechanic/GetMyMechanicApplicationUseCase.js";
import { BlockUserUseCase } from "../application/useCase/admin/BlockUserUseCase.js";
import { UnblockUserUseCase } from "../application/useCase/admin/UnblockUserUseCase.js";
import { EmergencyRequestRepository } from "../infrastructure/repositories/EmergencyRequestRepository.js";
import { CreateEmergencyRequestUseCase } from "../application/useCase/emergency/CreateEmergencyRequestUseCase.js";
import { CreateEmerencyRequestValidator } from "../application/validators/CreateEmergencyRequestValidator.js";
import { CreateEmergencyRequestController } from "../presentation/controllers/EmergencyRequestController.js";
import { UploadEmergencyImagesUseCase } from "../application/useCase/emergency/UploadEmergencyImagesUseCase.js";
import { UploadEmergencyImagesController } from "../presentation/controllers/UploademergencyImagesController.js";
import { RedisPasswordResetTokenRepository } from "../infrastructure/repositories/RedisPasswordResetTokenRepository.js";
import { PasswordResetTokenService } from "../infrastructure/services/PasswordResetTokenService.js";
import { ResetPasswordUseCase } from "../application/useCase/auth/ResetPasswordUseCase.js";
import { VerifyPasswordResetOtpUseCase } from "../application/useCase/auth/VerifyPasswordResetOtpUseCase.js";
import { RequestPasswordResetUseCase } from "../application/useCase/auth/RequestPasswordResetUseCaset.js";
import { RequestPasswordResetController } from "../presentation/controllers/RequestPasswordResetController.js";
import { VerifyPasswordResetOtpController } from "../presentation/controllers/VerifyPasswordResetController.js";
import { ResetPasswordController } from "../presentation/controllers/ResetPasswordController.js";
import { ApproveMechanicApplicationUseCase } from "../application/useCase/admin/ApproveMechanicApplicationUseCase.js";
import { RejectMechanicApplicationUseCase } from "../application/useCase/admin/RejectMechanicApplicationUseCase.js";
import { SwitchActiveRoleUseCase } from "../application/useCase/auth/SwitchActiveRoleUseCase.js";
import { MongoMechanicAvailabilityRepository } from "../infrastructure/repositories/MongoMechanicAvailabilityRepository.js";
import { GetMechanicAvailabilityUseCase } from "../application/useCase/mechanic/GetMechanicAvailabilityUseCase.js";
import { UpdateMechanicAvailabilityUseCase } from "../application/useCase/mechanic/UpdateMechanicAvailabilityUseCase.js";
import { GetNearbyEmergencyRequestsUseCase } from "../application/useCase/mechanic/GetNearbyEmergencyRequestsUseCase.js";
import { AcceptEmergencyRequestUseCase } from "../application/useCase/mechanic/AcceptEmergencyRequestUseCase.js";
import { RejectEmergencyRequestUseCase as RejectEmergencyRequestMechanicUseCase } from "../application/useCase/mechanic/RejectEmergencyRequestUseCase.js";
import { GetAssignedEmergencyRequestDetailsUseCase } from "../application/useCase/mechanic/GetMechanicAssignedRequestUseCase.js";
import { GetEmergencyRequestStatusUseCase } from "../application/useCase/emergency/GetEmergencyRequestStatusUseCase.js";
import { GetUserEmergencyRequestsUseCase } from "../application/useCase/emergency/GetUserEmergencyRequestsUseCase.js";
import { MechanicEmergencyController } from "../presentation/controllers/mechanic/MechanicEmergencyController.js";
import { EmergencyRequestStatusController } from "../presentation/controllers/emergency/EmergencyRequestStatusController.js";
import { SocketMechanicNotificationService } from "../infrastructure/services/SocketMechanicNotification.js";
import type { Server } from "socket.io";
import { GetMechanicAcceptedRequestsUseCase } from "../application/useCase/mechanic/GetMechanicAcceptedRequestUseCase.js";
import { StartEmergencyTravelUseCase } from "../application/useCase/mechanic/StartEmergencyTravelUseCase.js";
import { UpdateMechanicLiveLocationUseCase } from "../application/useCase/mechanic/UpdateMechanicLiveLocationUseCase.js";
import { RedisMechanicLocationStore } from "../infrastructure/services/RedisMechanicLocationStore.js";
import { JoinEmergencyTrackingUseCase } from "../application/useCase/user/JoinEmergencyTrackingUseCase.js";
import { GetActiveEmergencyRequestUseCase } from "../application/useCase/user/GetActiveEmergencyRequestUseCase.js";
import { ConfirmArrivalUseCase } from "../application/useCase/mechanic/ConfirmArrivalUseCase.js";
import { MechanicScheduleRepository } from "../infrastructure/repositories/MechanicScheduleRepository.js";
import { CreateMechanicScheduleUseCase } from "../application/useCase/mechanic/CreateMechanicScheduleUseCase.js";
import { GetMechanicScheduleUseCase } from "../application/useCase/mechanic/GetMechanicSceduleUseCase.js";
import { UpdateMechanicScheduleUseCase } from "../application/useCase/mechanic/UpdateMechanicScheduleUseCase.js";
import { MechanicScheduleController } from "../presentation/controllers/mechanic/CreateScheduleController.js";
import { UpdateMechanicServiceLocationUseCase } from "../application/useCase/mechanic/UpdateMechanicServiceLocatioUseCase.js";
import { MechanicCategoryRepository } from "../infrastructure/repositories/MechanicCategoryRepository.js";
import { MechanicSpecializationValidator } from "../application/validators/MechanicSpecializationValidator.js";
import { ReviewMechanicSpecializationUseCase } from "../application/useCase/admin/ReviewMechanicSpecializationUseCase.js";
import { MongoTransactionManager } from "../infrastructure/databases/MongoTransactionManager.js";
import { ReviewMechanicSpecializationController } from "../presentation/controllers/admin/ReviewMechanicSpecializationController.js";
import { CreateMechanicCategoryUseCase } from "../application/useCase/admin/CreateMechanicCategoryUseCase.js";
import { GetMechanicCategoriesUseCase } from "../application/useCase/admin/GetMechanicCategoryUseCase.js";
import { MechanicCategoryController } from "../presentation/controllers/admin/MechanicCategoryController.js";
import { UpdateMechanicCategoryStatusUseCase } from "../application/useCase/admin/UpdateMechanicCategoryStatusUseCase.js";
import { UpdateMechanicCategoryUseCase } from "../application/useCase/admin/UpdateMechanicCategoryUseCase.js";
import { CreateSlotBookingUseCase } from "../application/useCase/user/CreateSlotBookingUseCase.js";
import { BookingRepository } from "../infrastructure/repositories/BookingRepository.js";
import { BookingController } from "../presentation/controllers/Booking/BookingController.js";
import {
    MongoEmergencyEstimateRepository,
    MongoEmergencyInspectionRepository,
    MongoEmergencyPaymentRepository,
    MongoEmergencyRepairRepository,
    MongoEmergencyServiceReportRepository,
} from "../infrastructure/repositories/MongoEmergencyWorkflowRepositories.js";
import { CancelEmergencyRequestUseCase } from "../application/useCase/emergency/CancelEmergencyRequestUseCase.js";
import {
    CompleteEmergencyInspectionUseCase,
    StartEmergencyInspectionUseCase,
} from "../application/useCase/emergency/EmergencyInspectionUseCases.js";
import {
    ApproveEmergencyEstimateUseCase,
    RejectEmergencyEstimateUseCase,
    SubmitEmergencyEstimateUseCase,
} from "../application/useCase/emergency/EmergencyEstimateUseCases.js";
import {
    CreateEmergencyPaymentOrderUseCase,
    EmergencyPaymentSettlementHelper,
    VerifyEmergencyPaymentUseCase,
} from "../application/useCase/emergency/EmergencyPaymentUseCases.js";
import {
    CompleteEmergencyRepairUseCase,
    StartEmergencyRepairUseCase,
    UpdateEmergencyRepairProgressUseCase,
} from "../application/useCase/emergency/EmergencyRepairUseCases.js";
import { GetEmergencyServiceReportUseCase } from "../application/useCase/emergency/GetEmergencyServiceReportUseCase.js";
import { EmergencyWorkflowController } from "../presentation/controllers/emergency/EmergencyWorkflowController.js";
import { EmergencyCallSocketHandler } from "../presentation/socket/EmergencyCallSocketHandler.js";
import { AesBankEncryptionService } from "../infrastructure/services/AesBankEncryptionService.js";
import { MongoMechanicBankAccountRepository } from "../infrastructure/repositories/MongoMechanicBankAccountRepository.js";
import {
    GetMyMechanicBankDetailsUseCase,
    UpsertMechanicBankDetailsUseCase,
} from "../application/useCase/mechanic/MechanicBankUseCases.js";
import {
    ApproveMechanicBankDetailsUseCase,
    GetAdminBankSubmissionDetailsUseCase,
    GetAdminBankSubmissionsUseCase,
    GetMechanicBankVerificationHistoryUseCase,
    RejectMechanicBankDetailsUseCase,
    RequestMechanicBankCorrectionsUseCase,
} from "../application/useCase/admin/AdminBankVerificationUseCases.js";
import { MechanicBankController } from "../presentation/controllers/mechanic/MechanicBankController.js";
import { AdminBankController } from "../presentation/controllers/admin/AdminBankController.js";
import { MongoWalletRepository } from "../infrastructure/repositories/MongoWalletRepository.js";
import { MongoWalletTransactionRepository } from "../infrastructure/repositories/MongoWalletTransactionRepository.js";
import { MongoEmergencyPaymentAllocationRepository } from "../infrastructure/repositories/MongoEmergencyPaymentAllocationRepository.js";
import {
    GetAdminCommissionDashboardUseCase,
    GetMechanicWalletDashboardUseCase,
    GetSuperAdminRevenueDashboardUseCase,
} from "../application/useCase/wallet/WalletDashboardUseCases.js";
import { WalletDashboardController } from "../presentation/controllers/wallet/WalletDashboardController.js";

// ─── Infrastructure Layer (Repositories & Services) ─────────────────────────

export const userRepository = new MongoUserRepository();

const passwordHasher = new BcryptPasswordHasher();

export const tokenService = new JwtTokenService()

export const auth = authMiddleware(tokenService, userRepository)

const registerUserValidator = new RegisterUserValidator()



const otpRepository = new MongoOtpRepository()

const otpService = new OtpService()

const emailService = new EmailService()

const sendOtpUseCase = new SendOtpUseCase(otpRepository, otpService, emailService)


const pendingRegistrationRepository = new RedisPendingRegistrationRepository()

const resendOtpUseCase = new ResentOtpUseCase(otpRepository, otpService, emailService, pendingRegistrationRepository)

const registerUserUseCase = new RegisterUserUseCase(
    passwordHasher,
    userRepository,
    registerUserValidator,
    sendOtpUseCase,
    pendingRegistrationRepository
)

const loginUserUseCase = new LoginUserUseCase(userRepository, passwordHasher, tokenService)

const verifyotpUseCase = new VerifyOtpUseCase(otpRepository,
    otpService
    , pendingRegistrationRepository,
    userRepository,
    tokenService
)

const cookieService = new CookieService()

export const verifyotpcontroller = new VerifyOtpController(verifyotpUseCase,
    cookieService
)


const vehiceRepository = new VehicleRepostory()

const vehicleValidator = new VehicleValidator()

const s3StorageService = new S3StorageService()

const createVehicleUseCase = new CreateVehicleUseCase(vehiceRepository, vehicleValidator, s3StorageService)

const getVehicleUseCase = new GetVehilceUseCase(vehiceRepository, s3StorageService)

const getVehiclebyIdUseCase = new GetVehicleByIdUseCase(vehiceRepository, s3StorageService)

const updateVehicleUseCase = new UpdateVehicleUseCase(vehiceRepository, s3StorageService)

const removeVehicleUseCase = new DeleteVehicleUseCase(vehiceRepository)

const logger = new Logger()


const superAdminRepository = new MongoSuperAdminRepository()

const getAdminUseCase = new GetAdminUseCase(superAdminRepository)


export const superAdminController = new SuperAdminController(getAdminUseCase)

export const createVehicleController = new CreateVehicleController(createVehicleUseCase,
    getVehicleUseCase,
    getVehiclebyIdUseCase,
    updateVehicleUseCase,
    removeVehicleUseCase
)

const googleAuthService = new GoogleAuthService()

const googleLoginUseCase = new GoogleLoginUseCase(googleAuthService,
    userRepository,
    tokenService
)

const adminUserRepository = new MongoAdminUserRepository()

const getUserUseCase = new GetUserUseCase(adminUserRepository)


const getCurrentUserUseCase = new GetCurrentUserUseCase(userRepository)

const blockUserUseCase = new BlockUserUseCase(userRepository)

const unblockUserCase = new UnblockUserUseCase(userRepository)

const mediaRepository = new MediaRepository()


const uploadMediaUseCase = new UploadMediaUseCase(
    mediaRepository,
    s3StorageService
)

const getMediaUseCase = new GetMediaUseCase(mediaRepository, s3StorageService)

const deleteMediaUseCase = new DeleteMediaUseCase(mediaRepository, s3StorageService)


// ─── Mechanic Application ───────────────────────────────────────────────────


const mechanicApplicationRepository = new MongoMechanicApplicaitonRepository()

const getMechanicApplicatinUseCase = new GetMechanicApplicationUseCase(mechanicApplicationRepository)


const reviewMechanicSpecializationUseCase = new ReviewMechanicSpecializationUseCase(mechanicApplicationRepository)

const transactionMapper = new MongoTransactionManager()
const approveMechanicApplicationUseCase = new ApproveMechanicApplicationUseCase(
    mechanicApplicationRepository,
    userRepository,
    transactionMapper
)


const mechanicCategoryRepository = new MechanicCategoryRepository()
const mechanicCategoryLookupService = new MechanicCategoryLookupService(mechanicCategoryRepository)

const getMechanicApplicationDocumentUrlUseCase = new GetMechanicApplicationDocumentUrlUseCase(
    mechanicApplicationRepository,
    s3StorageService
)

const reviewMechanicDocumentUseCase = new ReviewMechanicDocumentUseCase(
    mechanicApplicationRepository
)

export const reviewMechanicDocumentController = new ReviewMechanicDocumentController(
    reviewMechanicDocumentUseCase,
    getMechanicApplicationDocumentUrlUseCase,
    mechanicCategoryLookupService
)

export const reviewMechanicSpecializationController = new ReviewMechanicSpecializationController(
    reviewMechanicSpecializationUseCase,
    mechanicCategoryLookupService
)
const rejectdMechanicAppliationUseCase = new RejectMechanicApplicationUseCase(mechanicApplicationRepository)

export const adminController = new AdminController(
    getUserUseCase,
    getMechanicApplicatinUseCase,
    blockUserUseCase,
    unblockUserCase,
    approveMechanicApplicationUseCase,
    rejectdMechanicAppliationUseCase,
    mechanicCategoryLookupService)

const createMechanicCategoryUseCase = new CreateMechanicCategoryUseCase(mechanicCategoryRepository)

const getMechanicCategoryUseCase = new GetMechanicCategoriesUseCase(mechanicCategoryRepository)

const updateMechanicCategoryStautsUseCase = new UpdateMechanicCategoryStatusUseCase(mechanicCategoryRepository)

const updateMechanicCategoryUseCase = new UpdateMechanicCategoryUseCase(mechanicCategoryRepository)

export const mechaniccategoryController = new MechanicCategoryController(
    createMechanicCategoryUseCase
    , getMechanicCategoryUseCase,
    updateMechanicCategoryUseCase,
    updateMechanicCategoryStautsUseCase,
)

const mechanicApplicationValidator = new MechanicApplicationValidator()


const mechanicSpecializationValidator = new MechanicSpecializationValidator(mechanicCategoryRepository)
const saveMechanicDraftUseCase = new SaveMechanicDraftUseCase(
    mechanicApplicationRepository,
    mechanicApplicationValidator,
    mechanicSpecializationValidator

)
const mechanicAvailabilityRepository = new MongoMechanicAvailabilityRepository()
const bookingRepository = new BookingRepository()
const razorpayService = new RazorpayService()
export const mechanicLocationStore = new RedisMechanicLocationStore()

export const emergencyRequestRepository = new EmergencyRequestRepository();
const emergencyInspectionRepository = new MongoEmergencyInspectionRepository();
const emergencyEstimateRepository = new MongoEmergencyEstimateRepository();
const emergencyPaymentRepository = new MongoEmergencyPaymentRepository();
const emergencyRepairRepository = new MongoEmergencyRepairRepository();
const emergencyServiceReportRepository = new MongoEmergencyServiceReportRepository();

const adminJobMonitorNotifier = new SocketAdminJobMonitorNotifier();
const emergencyNotificationService = new SocketMechanicNotificationService(
    undefined,
    adminJobMonitorNotifier
);
const createEmergencyRequestValidator = new CreateEmerencyRequestValidator();

export function createEmergencyDependencies(io: Server) {
    emergencyNotificationService.setServer(io);
    adminJobMonitorNotifier.setServer(io);

    const createEmergencyRequestUseCase =
        new CreateEmergencyRequestUseCase(
            emergencyRequestRepository,
            vehiceRepository,
            createEmergencyRequestValidator,
            mechanicAvailabilityRepository,
            emergencyNotificationService,
            userRepository,
            mechanicApplicationRepository,
            mechanicCategoryRepository,
            bookingRepository
        );

    const createEmergencyRequestController =
        new CreateEmergencyRequestController(
            createEmergencyRequestUseCase,
            adminJobMonitorNotifier
        );

    const emergencyCallSocketHandler =
        new EmergencyCallSocketHandler(
            io,
            emergencyRequestRepository,
            userRepository
        );

    return {
        createEmergencyRequestController,
        emergencyCallSocketHandler,
    };
}
const emergencyImageUploadUseCase = new UploadEmergencyImagesUseCase(
    s3StorageService
);

export const emergencyImageUploadController = new UploadEmergencyImagesController(
    emergencyImageUploadUseCase
);


const submitMechanicApplicationUseCase = new SubmitMechanicApplicationUseCase(mechanicApplicationRepository, mechanicApplicationValidator, mechanicSpecializationValidator)

const getMyMechanicApplicationUseCase = new GetMyMechanicApplicationUseCase(mechanicApplicationRepository)

const updateMechanicServiceLocationuseCase = new UpdateMechanicServiceLocationUseCase(mechanicApplicationRepository)

export const mechanicApplicationController = new MechanicApplicationController(
    saveMechanicDraftUseCase,
    submitMechanicApplicationUseCase,
    getMyMechanicApplicationUseCase,
    updateMechanicServiceLocationuseCase,
    mechanicCategoryLookupService,
    getMechanicApplicationDocumentUrlUseCase
)



export const uploadMediaController = new UploadMediaController(uploadMediaUseCase, getMediaUseCase, deleteMediaUseCase, s3StorageService)

const switchActiveRoleUseCase = new SwitchActiveRoleUseCase(userRepository)

const refreshTokenUseCase = new RefreshTokenUseCase(userRepository, tokenService)

export const authcontroller = new AuthController(registerUserUseCase,
    loginUserUseCase,
    googleLoginUseCase,
    resendOtpUseCase,
    cookieService,
    getCurrentUserUseCase,
    refreshTokenUseCase,
    logger,
    switchActiveRoleUseCase


)


const passwordResetTokenRepository =
    new RedisPasswordResetTokenRepository();

const passwordResetTokenService =
    new PasswordResetTokenService();

const requestPasswordResetUseCase =
    new RequestPasswordResetUseCase(
        userRepository,
        otpRepository,
        otpService,
        emailService
    );

const verifyPasswordResetOtpUseCase =
    new VerifyPasswordResetOtpUseCase(
        otpRepository,
        otpService,
        passwordResetTokenService,
        passwordResetTokenRepository
    );

const resetPasswordUseCase =
    new ResetPasswordUseCase(
        userRepository,
        passwordResetTokenRepository,
        passwordResetTokenService,
        passwordHasher
    );


export const requestPasswordResetController = new RequestPasswordResetController(requestPasswordResetUseCase)

export const verifyPasswordResetOtpController = new VerifyPasswordResetOtpController(verifyPasswordResetOtpUseCase)

export const resetPasswordController = new ResetPasswordController(resetPasswordUseCase)


// ─── Mechanic Emergency (Availability, Nearby, Accept/Reject) ───────────────


const getMechanicAvailabilityUseCase = new GetMechanicAvailabilityUseCase(
    mechanicAvailabilityRepository
)

const updateMechanicAvailabilityUseCase = new UpdateMechanicAvailabilityUseCase(
    mechanicAvailabilityRepository
)

const getNearbyEmergencyRequestsUseCase = new GetNearbyEmergencyRequestsUseCase(
    emergencyRequestRepository,
    mechanicAvailabilityRepository,
    userRepository,
    mechanicApplicationRepository,
    vehiceRepository,
    mechanicCategoryRepository,
    bookingRepository
)

const acceptEmergencyRequestUseCase = new AcceptEmergencyRequestUseCase(
    emergencyRequestRepository,
    userRepository,
    mechanicApplicationRepository,
    mechanicAvailabilityRepository,
    vehiceRepository,
    mechanicCategoryRepository,
    bookingRepository,
    emergencyNotificationService
)

const rejectEmergencyRequestMechanicUseCase = new RejectEmergencyRequestMechanicUseCase(
    emergencyRequestRepository
)

const getAssignedEmergencyRequestDetailsUseCase = new GetAssignedEmergencyRequestDetailsUseCase(
    emergencyRequestRepository,
    vehiceRepository,
    emergencyInspectionRepository,
    emergencyEstimateRepository,
    emergencyPaymentRepository,
    emergencyRepairRepository,
    s3StorageService
)

const getMechanicAcceptRequestUseCase = new GetMechanicAcceptedRequestsUseCase(emergencyRequestRepository)

const startemergencyTravelUseCase = new StartEmergencyTravelUseCase(
    emergencyRequestRepository,
    emergencyNotificationService
)

const confirmArrivalUseCase =
    new ConfirmArrivalUseCase(
        emergencyRequestRepository,
        emergencyNotificationService
    );


const updateMechanicLiveLocationUseCase = new UpdateMechanicLiveLocationUseCase(emergencyRequestRepository,
    mechanicLocationStore
)

export { updateMechanicLiveLocationUseCase }

export const mechanicEmergencyController = new MechanicEmergencyController(
    updateMechanicAvailabilityUseCase,
    getNearbyEmergencyRequestsUseCase,
    acceptEmergencyRequestUseCase,
    rejectEmergencyRequestMechanicUseCase,
    getAssignedEmergencyRequestDetailsUseCase,
    getMechanicAcceptRequestUseCase,
    startemergencyTravelUseCase,
    confirmArrivalUseCase,
    getMechanicAvailabilityUseCase
)


const getEmergencyRequestStatusUseCase = new GetEmergencyRequestStatusUseCase(
    emergencyRequestRepository,
    vehiceRepository,
    mechanicLocationStore,
    emergencyInspectionRepository,
    emergencyEstimateRepository,
    emergencyPaymentRepository,
    emergencyRepairRepository,
    s3StorageService
)

const getUserEmergencyRequestsUseCase = new GetUserEmergencyRequestsUseCase(
    emergencyRequestRepository
)


const joinEmergencyTrackingUseCase = new JoinEmergencyTrackingUseCase(emergencyRequestRepository)

export { joinEmergencyTrackingUseCase }

const getActiveEmergencyRequestUseCase = new GetActiveEmergencyRequestUseCase(emergencyRequestRepository)

export const emergencyRequestStatusController = new EmergencyRequestStatusController(
    getEmergencyRequestStatusUseCase,
    getUserEmergencyRequestsUseCase,
    getActiveEmergencyRequestUseCase
)
export { getActiveEmergencyRequestUseCase }

const cancelEmergencyRequestUseCase = new CancelEmergencyRequestUseCase(
    emergencyRequestRepository,
    emergencyRepairRepository,
    mechanicLocationStore,
    emergencyNotificationService
)

const startInspectionUseCase = new StartEmergencyInspectionUseCase(
    emergencyRequestRepository,
    emergencyInspectionRepository,
    emergencyNotificationService
)

const completeInspectionUseCase = new CompleteEmergencyInspectionUseCase(
    emergencyRequestRepository,
    emergencyInspectionRepository,
    emergencyNotificationService
)

const submitEstimateUseCase = new SubmitEmergencyEstimateUseCase(
    emergencyRequestRepository,
    emergencyInspectionRepository,
    emergencyEstimateRepository,
    transactionMapper,
    emergencyNotificationService
)

const approveEstimateUseCase = new ApproveEmergencyEstimateUseCase(
    emergencyRequestRepository,
    emergencyEstimateRepository,
    emergencyNotificationService
)

const rejectEstimateUseCase = new RejectEmergencyEstimateUseCase(
    emergencyRequestRepository,
    emergencyEstimateRepository,
    emergencyNotificationService
)

export const walletRepository = new MongoWalletRepository();
export const walletTransactionRepository = new MongoWalletTransactionRepository();
const emergencyPaymentAllocationRepository =
    new MongoEmergencyPaymentAllocationRepository();

const emergencyPaymentSettlementHelper = new EmergencyPaymentSettlementHelper(
    emergencyRequestRepository,
    emergencyEstimateRepository,
    emergencyPaymentRepository,
    transactionMapper,
    emergencyNotificationService,
    emergencyPaymentAllocationRepository,
    walletRepository,
    walletTransactionRepository
)

const createEmergencyPaymentOrderUseCase = new CreateEmergencyPaymentOrderUseCase(
    emergencyRequestRepository,
    emergencyEstimateRepository,
    emergencyPaymentRepository,
    razorpayService
)

const verifyEmergencyPaymentUseCase = new VerifyEmergencyPaymentUseCase(
    emergencyRequestRepository,
    emergencyPaymentRepository,
    razorpayService,
    emergencyPaymentSettlementHelper
)

const startRepairUseCase = new StartEmergencyRepairUseCase(
    emergencyRequestRepository,
    emergencyInspectionRepository,
    emergencyEstimateRepository,
    emergencyPaymentRepository,
    emergencyRepairRepository,
    emergencyNotificationService
)

const updateRepairProgressUseCase = new UpdateEmergencyRepairProgressUseCase(
    emergencyRequestRepository,
    emergencyRepairRepository,
    emergencyNotificationService
)

const completeRepairUseCase = new CompleteEmergencyRepairUseCase(
    emergencyRequestRepository,
    emergencyRepairRepository,
    transactionMapper,
    mechanicLocationStore,
    emergencyNotificationService,
    {
        userRepository,
        vehicleRepository: vehiceRepository,
        mechanicApplicationRepository,
        inspectionRepository: emergencyInspectionRepository,
        estimateRepository: emergencyEstimateRepository,
        emergencyPaymentRepository,
        serviceReportRepository: emergencyServiceReportRepository,
        fileStorageService: s3StorageService,
    }
)

const getEmergencyServiceReportUseCase = new GetEmergencyServiceReportUseCase(
    emergencyRequestRepository,
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    emergencyInspectionRepository,
    emergencyEstimateRepository,
    emergencyPaymentRepository,
    emergencyRepairRepository,
    s3StorageService,
    emergencyServiceReportRepository
)

export const emergencyWorkflowController = new EmergencyWorkflowController(
    cancelEmergencyRequestUseCase,
    startInspectionUseCase,
    completeInspectionUseCase,
    submitEstimateUseCase,
    approveEstimateUseCase,
    rejectEstimateUseCase,
    createEmergencyPaymentOrderUseCase,
    verifyEmergencyPaymentUseCase,
    startRepairUseCase,
    updateRepairProgressUseCase,
    completeRepairUseCase,
    getEmergencyServiceReportUseCase
)

const mechanicScheduleRepository = new MechanicScheduleRepository()

const createMechanicScheduleUseCase = new CreateMechanicScheduleUseCase(mechanicScheduleRepository)

const getMechanicScheduleUseCase = new GetMechanicScheduleUseCase(
    mechanicScheduleRepository,
    bookingRepository
)


const updateMechanicSceduleUseCase = new UpdateMechanicScheduleUseCase(
    mechanicScheduleRepository,
    bookingRepository
)

//booking

const createSlotBookingUseCase = new CreateSlotBookingUseCase(
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    mechanicScheduleRepository,
    bookingRepository,
    mechanicCategoryRepository
)

export const bookingController = new BookingController(createSlotBookingUseCase)

const paymentRepository = new PaymentRepository()

const paymentSettlementHelper = new PaymentSettlementHelper(
    bookingRepository,
    paymentRepository,
    razorpayService,
    transactionMapper,
    walletRepository,
    walletTransactionRepository,
    paymentRepository
)

const discoverAvailableMechanicsUseCase = new DiscoverAvailableMechanicsUseCase(
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    mechanicScheduleRepository,
    bookingRepository,
    mechanicCategoryRepository
)

const createBookingReservationUseCase = new CreateBookingReservationUseCase(
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    mechanicScheduleRepository,
    bookingRepository,
    transactionMapper,
    mechanicCategoryRepository
)

const createPaymentOrderUseCase = new CreatePaymentOrderUseCase(
    bookingRepository,
    paymentRepository,
    razorpayService
)

const verifyPaymentUseCase = new VerifyPaymentUseCase(
    bookingRepository,
    paymentRepository,
    razorpayService,
    paymentSettlementHelper
)

const handlePaymentWebhookUseCase = new HandlePaymentWebhookUseCase(
    bookingRepository,
    paymentRepository,
    razorpayService,
    paymentSettlementHelper,
    emergencyPaymentRepository,
    emergencyPaymentSettlementHelper
)

const getBookingStatusUseCase = new GetBookingStatusUseCase(
    bookingRepository,
    paymentRepository
)

const getBookingDetailsUseCase = new GetBookingDetailsUseCase(
    bookingRepository,
    paymentRepository,
    vehiceRepository,
    userRepository,
    mechanicApplicationRepository,
    mechanicScheduleRepository,
    mechanicCategoryRepository,
    s3StorageService
)

const getMyBookingsUseCase = new GetMyBookingsUseCase(
    bookingRepository,
    vehiceRepository,
    userRepository,
    mechanicApplicationRepository,
    paymentRepository
)

const getMechanicBookingsUseCase = new GetMechanicBookingsUseCase(
    bookingRepository,
    vehiceRepository,
    userRepository,
    paymentRepository,
    mechanicScheduleRepository,
    mechanicCategoryRepository,
    s3StorageService
)

const startMechanicBookingUseCase = new StartMechanicBookingUseCase(
    bookingRepository
)

const completeMechanicBookingUseCase = new CompleteMechanicBookingUseCase(
    bookingRepository,
    paymentRepository,
    paymentRepository,
    walletRepository,
    walletTransactionRepository,
    transactionMapper
)

export const discoverMechanicsController = new DiscoverMechanicsController(
    discoverAvailableMechanicsUseCase
)

export const createReservationController = new CreateReservationController(
    createBookingReservationUseCase,
    adminJobMonitorNotifier
)

export const createPaymentOrderController = new CreatePaymentOrderController(
    createPaymentOrderUseCase
)

export const verifyPaymentController = new VerifyPaymentController(
    verifyPaymentUseCase,
    adminJobMonitorNotifier
)

export const bookingStatusController = new BookingStatusController(
    getBookingStatusUseCase,
    getBookingDetailsUseCase
)

export const getMyBookingsController = new GetMyBookingsController(
    getMyBookingsUseCase
)

export const mechanicBookingController = new MechanicBookingController(
    getMechanicBookingsUseCase,
    getBookingDetailsUseCase,
    startMechanicBookingUseCase,
    completeMechanicBookingUseCase,
    adminJobMonitorNotifier
)

export const razorpayWebhookController = new RazorpayWebhookController(
    handlePaymentWebhookUseCase,
    adminJobMonitorNotifier
)

export const mechanicScheduleController =
    new MechanicScheduleController(
        createMechanicScheduleUseCase,
        getMechanicScheduleUseCase,
        updateMechanicSceduleUseCase
    );

const bankEncryptionService = new AesBankEncryptionService();
const mechanicBankAccountRepository = new MongoMechanicBankAccountRepository();

const getMyMechanicBankDetailsUseCase = new GetMyMechanicBankDetailsUseCase(
    mechanicBankAccountRepository,
    userRepository
);
const upsertMechanicBankDetailsUseCase = new UpsertMechanicBankDetailsUseCase(
    mechanicBankAccountRepository,
    userRepository,
    bankEncryptionService
);

export const mechanicBankController = new MechanicBankController(
    getMyMechanicBankDetailsUseCase,
    upsertMechanicBankDetailsUseCase
);

const getAdminBankSubmissionsUseCase = new GetAdminBankSubmissionsUseCase(
    mechanicBankAccountRepository,
    userRepository
);
const getAdminBankSubmissionDetailsUseCase =
    new GetAdminBankSubmissionDetailsUseCase(
        mechanicBankAccountRepository,
        userRepository
    );
const approveMechanicBankDetailsUseCase =
    new ApproveMechanicBankDetailsUseCase(
        mechanicBankAccountRepository,
        userRepository
    );
const rejectMechanicBankDetailsUseCase = new RejectMechanicBankDetailsUseCase(
    mechanicBankAccountRepository,
    userRepository
);
const requestMechanicBankCorrectionsUseCase =
    new RequestMechanicBankCorrectionsUseCase(
        mechanicBankAccountRepository,
        userRepository
    );
const getMechanicBankVerificationHistoryUseCase =
    new GetMechanicBankVerificationHistoryUseCase(
        mechanicBankAccountRepository
    );

export const adminBankController = new AdminBankController(
    getAdminBankSubmissionsUseCase,
    getAdminBankSubmissionDetailsUseCase,
    approveMechanicBankDetailsUseCase,
    rejectMechanicBankDetailsUseCase,
    requestMechanicBankCorrectionsUseCase,
    getMechanicBankVerificationHistoryUseCase
);

const getMechanicWalletDashboardUseCase =
    new GetMechanicWalletDashboardUseCase(
        userRepository,
        walletRepository,
        walletTransactionRepository,
        walletTransactionRepository,
        bookingRepository
    );

const getAdminCommissionDashboardUseCase =
    new GetAdminCommissionDashboardUseCase(
        userRepository,
        walletRepository,
        walletTransactionRepository,
        walletTransactionRepository,
        bookingRepository
    );

const getSuperAdminRevenueDashboardUseCase =
    new GetSuperAdminRevenueDashboardUseCase(
        userRepository,
        walletRepository,
        walletTransactionRepository,
        walletTransactionRepository,
        bookingRepository
    );

export const walletDashboardController = new WalletDashboardController(
    getMechanicWalletDashboardUseCase,
    getAdminCommissionDashboardUseCase,
    getSuperAdminRevenueDashboardUseCase
);

const adminJobMonitoringRepository = new MongoAdminJobMonitoringRepository();

const getAdminJobOverviewStatsUseCase = new GetAdminJobOverviewStatsUseCase(
    adminJobMonitoringRepository,
    userRepository
);

const getAdminJobsUseCase = new GetAdminJobsUseCase(
    adminJobMonitoringRepository,
    userRepository,
    vehiceRepository
);

const getAdminJobDetailsUseCase = new GetAdminJobDetailsUseCase(
    adminJobMonitoringRepository,
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    s3StorageService
);

const getAdminEmergencyServiceReportUseCase =
    new GetAdminEmergencyServiceReportUseCase(
        adminJobMonitoringRepository,
        emergencyRequestRepository,
        userRepository,
        vehiceRepository,
        mechanicApplicationRepository,
        emergencyInspectionRepository,
        emergencyEstimateRepository,
        emergencyPaymentRepository,
        s3StorageService
    );

const getAdminEmergencyLiveLocationUseCase =
    new GetAdminEmergencyLiveLocationUseCase(
        emergencyRequestRepository,
        userRepository,
        mechanicLocationStore
    );

export const adminJobController = new AdminJobController(
    getAdminJobOverviewStatsUseCase,
    getAdminJobsUseCase,
    getAdminJobDetailsUseCase,
    getAdminEmergencyServiceReportUseCase,
    getAdminEmergencyLiveLocationUseCase
);


