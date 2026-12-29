import { LoginUserUseCase } from "../application/useCase/auth/LoginUserUseCase.js";
import {
    resolveReviewRateLimitConfig,
    resolveReviewReportRateLimitConfig,
} from "../application/constants/reviewConfig.js";
import { RatingSummaryService } from "../application/services/RatingSummaryService.js";
import { ReviewEligibilityService } from "../application/services/ReviewEligibilityService.js";
import { DismissReviewReportUseCase } from "../application/useCase/review/admin/DismissReviewReportUseCase.js";
import { GetAdminReviewDetailsUseCase } from "../application/useCase/review/admin/GetAdminReviewDetailsUseCase.js";
import { GetAdminReviewReportsUseCase } from "../application/useCase/review/admin/GetAdminReviewReportsUseCase.js";
import { GetAdminReviewStatisticsUseCase } from "../application/useCase/review/admin/GetAdminReviewStatisticsUseCase.js";
import { GetAdminReviewsUseCase } from "../application/useCase/review/admin/GetAdminReviewsUseCase.js";
import { GetReviewModerationHistoryUseCase } from "../application/useCase/review/admin/GetReviewModerationHistoryUseCase.js";
import { HideMechanicReviewUseCase } from "../application/useCase/review/admin/HideMechanicReviewUseCase.js";
import { ResolveReviewReportUseCase } from "../application/useCase/review/admin/ResolveReviewReportUseCase.js";
import { RestoreMechanicReviewUseCase } from "../application/useCase/review/admin/RestoreMechanicReviewUseCase.js";
import { EditServiceReviewUseCase } from "../application/useCase/review/EditServiceReviewUseCase.js";
import { GetMechanicOwnReviewsUseCase } from "../application/useCase/review/GetMechanicOwnReviewsUseCase.js";
import { GetMechanicRatingDashboardUseCase } from "../application/useCase/review/GetMechanicRatingDashboardUseCase.js";
import { GetMyReviewReportsUseCase } from "../application/useCase/review/GetMyReviewReportsUseCase.js";
import { GetPublicMechanicReviewsUseCase } from "../application/useCase/review/GetPublicMechanicReviewsUseCase.js";
import { GetServiceReviewEligibilityUseCase } from "../application/useCase/review/GetServiceReviewEligibilityUseCase.js";
import { SubmitReviewReportUseCase } from "../application/useCase/review/SubmitReviewReportUseCase.js";
import { SubmitServiceReviewUseCase } from "../application/useCase/review/SubmitServiceReviewUseCase.js";
import { MongoMechanicRatingSummaryRepository } from "../infrastructure/repositories/MongoMechanicRatingSummaryRepository.js";
import { MongoMechanicReviewReportRepository } from "../infrastructure/repositories/MongoMechanicReviewReportRepository.js";
import { MongoMechanicReviewRepository } from "../infrastructure/repositories/MongoMechanicReviewRepository.js";
import { RedisReviewRateLimiter } from "../infrastructure/services/RedisReviewRateLimiter.js";
import { AdminReviewController } from "../presentation/controllers/review/AdminReviewController.js";
import { CustomerReviewController } from "../presentation/controllers/review/CustomerReviewController.js";
import { MechanicReviewController } from "../presentation/controllers/review/MechanicReviewController.js";
import { ReviewReportController } from "../presentation/controllers/review/ReviewReportController.js";
import { GetAdminDashboardUseCase } from "../application/useCase/admin/GetAdminDashboardUseCase.js";
import { MongoAdminDashboardRepository } from "../infrastructure/repositories/MongoAdminDashboardRepository.js";
import { AdminDashboardController } from "../presentation/controllers/admin/AdminDashboardController.js";
import { GetMechanicDashboardUseCase } from "../application/useCase/mechanic/GetMechanicDashboardUseCase.js";
import { MongoMechanicDashboardRepository } from "../infrastructure/repositories/MongoMechanicDashboardRepository.js";
import { MechanicDashboardController } from "../presentation/controllers/mechanic/MechanicDashboardController.js";
import { GetUserDashboardUseCase } from "../application/useCase/user/GetUserDashboardUseCase.js";
import { UserDashboardController } from "../presentation/controllers/user/UserDashboardController.js";
import {
    resolveAiConversationConfig,
    resolveAiRateLimitConfig,
} from "../application/constants/aiConfig.ts";
import { VehicleSafetyRuleEvaluator } from "../application/services/VehicleSafetyRuleEvaluator.ts";
import { AnalyzeVehicleProblemUseCase } from "../application/useCase/ai/AnalyzeVehicleProblemUseCase.ts";
import { GeminiVehicleAssistantService } from "../infrastructure/services/ai/GeminiVehicleAssistantService.ts";
import { RedisAiAssistantRateLimiter } from "../infrastructure/services/RedisAiAssistantRateLimiter.ts";
import { RedisAiConversationStore } from "../infrastructure/services/RedisAiConversationStore.ts";
import { VehicleAssistantController } from "../presentation/controllers/ai/VehicleAssistantController.ts";
import { GetAdminApplicationHistoryUseCase } from "../application/useCase/adminApplication/GetAdminApplicationHistoryUseCase.ts";
import { GetAdminIdentityDocumentAccessUseCase } from "../application/useCase/adminApplication/GetAdminIdentityDocumentAccessUseCase.ts";
import { GetMyAdminApplicationUseCase } from "../application/useCase/adminApplication/GetMyAdminApplicationUseCase.ts";
import { SubmitAdminApplicationUseCase } from "../application/useCase/adminApplication/SubmitAdminApplicationUseCase.ts";
import { UploadAdminIdentityDocumentUseCase } from "../application/useCase/adminApplication/UploadAdminIdentityDocumentUseCase.ts";
import { WithdrawAdminApplicationUseCase } from "../application/useCase/adminApplication/WithdrawAdminApplicationUseCase.ts";
import { MongoAdminApplicationRepository } from "../infrastructure/repositories/MongoAdminApplicationRepository.ts";
import { MongoAdminIdentityDocumentRepository } from "../infrastructure/repositories/MongoAdminIdentityDocumentRepository.ts";
import { RedisAdminDocumentUploadRateLimiter } from "../infrastructure/services/RedisAdminDocumentUploadRateLimiter.ts";
import { GetAdminApplicationConfigUseCase } from "../application/useCase/adminApplication/GetAdminApplicationConfigUseCase.ts";
import { AdminApplicationController } from "../presentation/controllers/AdminApplicationController.ts";
import { resolveAdminIdentityScanConfig } from "../application/constants/adminApplicationConfig.ts";
import type { IIdentityDocumentVerificationService } from "../application/contracts/IIdentityDocumentVerificationService.ts";
import { GuardDutyIdentityDocumentVerificationService } from "../infrastructure/services/GuardDutyIdentityDocumentVerificationService.ts";
import { ManualIdentityDocumentVerificationService } from "../infrastructure/services/ManualIdentityDocumentVerificationService.ts";
import { FailClosedIdentityDocumentVerificationService } from "../infrastructure/services/FailClosedIdentityDocumentVerificationService.ts";
import { ProcessGuardDutyScanResultUseCase } from "../application/useCase/superadmin/adminApplication/ProcessGuardDutyScanResultUseCase.ts";
import { RescanAdminApplicationDocumentUseCase } from "../application/useCase/superadmin/adminApplication/RescanAdminApplicationDocumentUseCase.ts";
import { VerifyAdminApplicationIdentityUseCase } from "../application/useCase/superadmin/adminApplication/VerifyAdminApplicationIdentityUseCase.ts";
import { GuardDutyWebhookController } from "../presentation/controllers/GuardDutyWebhookController.ts";
import { s3Config } from "../infrastructure/services/s3/s3.Config.js";
import { ApproveAdminApplicationUseCase } from "../application/useCase/superadmin/adminApplication/ApproveAdminApplicationUseCase.ts";
import { GetSuperAdminApplicationDetailsUseCase } from "../application/useCase/superadmin/adminApplication/GetSuperAdminApplicationDetailsUseCase.ts";
import { GetSuperAdminApplicationDocumentAccessUseCase } from "../application/useCase/superadmin/adminApplication/GetSuperAdminApplicationDocumentAccessUseCase.ts";
import { GetSuperAdminApplicationHistoryUseCase } from "../application/useCase/superadmin/adminApplication/GetSuperAdminApplicationHistoryUseCase.ts";
import { GetSuperAdminApplicationStatsUseCase } from "../application/useCase/superadmin/adminApplication/GetSuperAdminApplicationStatsUseCase.ts";
import { GetSuperAdminApplicationsUseCase } from "../application/useCase/superadmin/adminApplication/GetSuperAdminApplicationsUseCase.ts";
import { RejectAdminApplicationUseCase } from "../application/useCase/superadmin/adminApplication/RejectAdminApplicationUseCase.ts";
import { SuperAdminApplicationController } from "../presentation/controllers/superadmin/SuperAdminApplicationController.ts";
import { CreateAdminSubscriptionPlanUseCase } from "../application/useCase/adminSubscription/CreateAdminSubscriptionPlanUseCase.js";
import { GetActiveAdminSubscriptionPlansUseCase } from "../application/useCase/adminSubscription/GetActiveAdminSubscriptionPlansUseCase.js";
import { GetAdminSubscriptionPlanByIdUseCase } from "../application/useCase/adminSubscription/GetAdminSubscriptionPlanByIdUseCase.js";
import { GetAdminSubscriptionPlansUseCase } from "../application/useCase/adminSubscription/GetAdminSubscriptionPlansUseCase.js";
import { UpdateAdminSubscriptionPlanStatusUseCase } from "../application/useCase/adminSubscription/UpdateAdminSubscriptionPlanStatusUseCase.js";
import { UpdateAdminSubscriptionPlanUseCase } from "../application/useCase/adminSubscription/UpdateAdminSubscriptionPlanUseCase.js";
import { MongoAdminSubscriptionPlanRepository } from "../infrastructure/repositories/MongoAdminSubscriptionPlanRepository.js";
import { AdminSubscriptionPlanController } from "../presentation/controllers/superadmin/AdminSubscriptionPlanController.js";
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
import { UploadPublicMediaUseCase } from "../application/useCase/admin/UploadPublicMediaUseCase.js";
import { GetPublicMediaUseCase } from "../application/useCase/media/GetPublicMediaUseCase.js";
import { UpdateMediaUseCase } from "../application/useCase/admin/UpdateMediaUseCase.js";
import { ReplaceMediaUseCase } from "../application/useCase/admin/ReplaceMediaUseCase.js";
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
import { MongoUserSubscriptionPlanRepository } from "../infrastructure/repositories/MongoUserSubscriptionPlanRepository.js";
import { MongoUserSubscriptionRepository } from "../infrastructure/repositories/MongoUserSubscriptionRepository.js";
import { MongoUserSubscriptionPaymentRepository } from "../infrastructure/repositories/MongoUserSubscriptionPaymentRepository.js";
import { ScheduledBookingEligibilityService } from "../application/services/ScheduledBookingEligibilityService.js";
import { CheckScheduledBookingEligibilityUseCase } from "../application/useCase/booking/CheckScheduledBookingEligibilityUseCase.js";
import { CheckBookingEligibilityController } from "../presentation/controllers/Booking/CheckBookingEligibilityController.js";
import { UserSubscriptionSettlementHelper } from "../application/services/UserSubscriptionSettlementHelper.js";
import {
    CreateUserSubscriptionPlanUseCase,
    GetActiveUserSubscriptionPlansUseCase,
    GetUserSubscriptionPlansUseCase,
    UpdateUserSubscriptionPlanStatusUseCase,
    UpdateUserSubscriptionPlanUseCase,
} from "../application/useCase/userSubscription/UserSubscriptionPlanUseCases.js";
import {
    CreateUserSubscriptionOrderUseCase,
    GetMyUserSubscriptionUseCase,
    GetUserSubscriptionHistoryUseCase,
    RecoverUserSubscriptionPaymentUseCase,
    VerifyUserSubscriptionPaymentUseCase,
} from "../application/useCase/userSubscription/UserSubscriptionPaymentUseCases.js";
import {
    GetSuperAdminUserSubscribersUseCase,
    GetSuperAdminUserSubscriptionPaymentsUseCase,
} from "../application/useCase/superadmin/GetSuperAdminUserSubscriptionsUseCases.js";
import { UserSubscriptionController } from "../presentation/controllers/userSubscription/UserSubscriptionController.js";
import { SuperAdminUserSubscriptionController } from "../presentation/controllers/superadmin/SuperAdminUserSubscriptionController.js";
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
import { MongoComplaintRepository } from "../infrastructure/repositories/MongoComplaintRepository.js";
import { SocketComplaintNotificationService } from "../infrastructure/services/SocketComplaintNotificationService.js";
import {
    CreateComplaintUseCase,
    GetCustomerComplaintDetailsUseCase,
    GetCustomerComplaintsUseCase,
    UploadComplaintEvidenceUseCase,
} from "../application/useCase/complaint/CustomerComplaintUseCases.js";
import {
    GetMechanicComplaintDetailsUseCase,
    GetMechanicComplaintsUseCase,
    GetMechanicDisciplinaryStatusUseCase,
    SubmitMechanicResponseUseCase,
} from "../application/useCase/complaint/MechanicComplaintUseCases.js";
import {
    ClaimComplaintInvestigationUseCase,
    GetAdminComplaintDetailsUseCase,
    GetAdminComplaintsUseCase,
    RequestMechanicResponseUseCase,
    ResolveComplaintUseCase,
} from "../application/useCase/complaint/AdminComplaintUseCases.js";
import { ComplaintController } from "../presentation/controllers/complaint/ComplaintController.js";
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
import {
    WalletDashboardController,
} from "../presentation/controllers/wallet/WalletDashboardController.js";
import {
    resolveCorsAllowedOrigins,
    resolveCsrfConfig,
} from "../application/constants/securityConfig.ts";
import { HmacCsrfTokenService } from "../infrastructure/services/HmacCsrfTokenService.ts";
import { CsrfSessionContextResolver } from "../infrastructure/services/CsrfSessionContextResolver.ts";
import { CsrfController } from "../presentation/controllers/CsrfController.ts";
import { originValidationMiddleware as createOriginValidationMiddleware } from "../presentation/middlewares/originValidationMiddleware.ts";
import { csrfProtectionMiddleware as createCsrfProtectionMiddleware } from "../presentation/middlewares/csrfProtectionMiddleware.ts";
import { createSocketAllowRequest } from "../presentation/middlewares/socketOriginValidation.ts";
import { MongoAdminSubscriptionRepository } from "../infrastructure/repositories/MongoAdminSubscriptionRepository.ts";
import { MongoAdminSubscriptionPaymentRepository } from "../infrastructure/repositories/MongoAdminSubscriptionPaymentRepository.ts";
import { AdminSubscriptionEntitlementService } from "../application/services/AdminSubscriptionEntitlementService.ts";
import { AdminSubscriptionSettlementHelper } from "../application/services/AdminSubscriptionSettlementHelper.ts";
import { GetMyAdminSubscriptionUseCase } from "../application/useCase/adminSubscription/GetMyAdminSubscriptionUseCase.ts";
import { GetAdminSubscriptionPaymentsUseCase } from "../application/useCase/adminSubscription/GetAdminSubscriptionPaymentsUseCase.ts";
import { CreateAdminSubscriptionOrderUseCase } from "../application/useCase/adminSubscription/CreateAdminSubscriptionOrderUseCase.ts";
import { VerifyAdminSubscriptionPaymentUseCase } from "../application/useCase/adminSubscription/VerifyAdminSubscriptionPaymentUseCase.ts";
import { CreateAdminSubscriptionRenewalOrderUseCase } from "../application/useCase/adminSubscription/CreateAdminSubscriptionRenewalOrderUseCase.ts";
import { RecoverAdminSubscriptionPaymentUseCase } from "../application/useCase/adminSubscription/RecoverAdminSubscriptionPaymentUseCase.ts";
import { GetSuperAdminSubscriptionStatsUseCase } from "../application/useCase/superadmin/GetSuperAdminSubscriptionStatsUseCase.ts";
import { GetSuperAdminAdminDetailsUseCase } from "../application/useCase/superadmin/GetSuperAdminAdminDetailsUseCase.ts";
import { GetSuperAdminAdminPaymentsUseCase } from "../application/useCase/superadmin/GetSuperAdminAdminPaymentsUseCase.ts";
import { SuspendAdminUseCase } from "../application/useCase/superadmin/SuspendAdminUseCase.ts";
import { RestoreAdminUseCase } from "../application/useCase/superadmin/RestoreAdminUseCase.ts";
import { GetSuperAdminSubscriptionPaymentsUseCase } from "../application/useCase/superadmin/GetSuperAdminSubscriptionPaymentsUseCase.ts";
import { GetSuperAdminSubscriptionPaymentDetailsUseCase } from "../application/useCase/superadmin/GetSuperAdminSubscriptionPaymentDetailsUseCase.ts";
import { AdminSubscriptionController } from "../presentation/controllers/adminSubscription/AdminSubscriptionController.ts";
import { adminEntitlementMiddleware } from "../presentation/middlewares/adminEntitlementMiddleware.ts";

// ─── Infrastructure Layer (Repositories & Services) ─────────────────────────

export const userRepository = new MongoUserRepository();

const adminSubscriptionRepository = new MongoAdminSubscriptionRepository();
const adminSubscriptionPaymentRepository =
    new MongoAdminSubscriptionPaymentRepository();
const adminApplicationRepository = new MongoAdminApplicationRepository();
const adminIdentityDocumentRepository =
    new MongoAdminIdentityDocumentRepository();
const adminSubscriptionPlanRepository =
    new MongoAdminSubscriptionPlanRepository();

export const adminSubscriptionEntitlementService =
    new AdminSubscriptionEntitlementService(
        userRepository,
        adminSubscriptionRepository
    );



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

const updateVehicleUseCase = new UpdateVehicleUseCase(vehiceRepository, s3StorageService, vehicleValidator)

const removeVehicleUseCase = new DeleteVehicleUseCase(vehiceRepository)

const logger = new Logger()


const superAdminRepository = new MongoSuperAdminRepository();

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

export const adminJobMonitorNotifier = new SocketAdminJobMonitorNotifier();

export const adminEntitlement = adminEntitlementMiddleware(
    adminSubscriptionEntitlementService,
    adminJobMonitorNotifier
);

const blockUserUseCase = new BlockUserUseCase(userRepository, adminJobMonitorNotifier)

const unblockUserCase = new UnblockUserUseCase(userRepository)

const mediaRepository = new MediaRepository()


const uploadMediaUseCase = new UploadMediaUseCase(
    mediaRepository,
    s3StorageService
)

const uploadPublicMediaUseCase = new UploadPublicMediaUseCase(
    mediaRepository,
    s3StorageService
)

const getMediaUseCase = new GetMediaUseCase(mediaRepository, s3StorageService)

const getPublicMediaUseCase = new GetPublicMediaUseCase(mediaRepository, s3StorageService)

const updateMediaUseCase = new UpdateMediaUseCase(mediaRepository, s3StorageService)

const replaceMediaUseCase = new ReplaceMediaUseCase(mediaRepository, s3StorageService)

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

export const mechanicReviewRepository = new MongoMechanicReviewRepository();
export const mechanicRatingSummaryRepository =
    new MongoMechanicRatingSummaryRepository();
export const mechanicReviewReportRepository =
    new MongoMechanicReviewReportRepository();

export const reviewEligibilityService = new ReviewEligibilityService(
    bookingRepository,
    emergencyRequestRepository,
    emergencyRepairRepository,
    mechanicReviewRepository
);

export const ratingSummaryService = new RatingSummaryService(
    mechanicReviewRepository,
    mechanicRatingSummaryRepository
);

export const reviewTransactionManager = transactionMapper;

const emergencyNotificationService = new SocketMechanicNotificationService(
    undefined,
    adminJobMonitorNotifier
);
export const complaintNotificationService =
    new SocketComplaintNotificationService();
const createEmergencyRequestValidator = new CreateEmerencyRequestValidator();

export function createEmergencyDependencies(io: Server) {
    emergencyNotificationService.setServer(io);
    adminJobMonitorNotifier.setServer(io);
    complaintNotificationService.setServer(io);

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



export const uploadMediaController = new UploadMediaController(
    uploadMediaUseCase,
    getMediaUseCase,
    deleteMediaUseCase,
    s3StorageService,
    uploadPublicMediaUseCase,
    getPublicMediaUseCase,
    updateMediaUseCase,
    replaceMediaUseCase
)

const switchActiveRoleUseCase = new SwitchActiveRoleUseCase(
    userRepository,
    adminJobMonitorNotifier,
    adminSubscriptionEntitlementService
)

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
    mechanicAvailabilityRepository,
    mechanicApplicationRepository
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
    },
    {
        emergencyPaymentRepository,
        emergencyAllocationRepository: emergencyPaymentAllocationRepository,
        walletRepository,
        walletTransactionRepository,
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

// User Premium Subscription
const userSubscriptionPlanRepository = new MongoUserSubscriptionPlanRepository();
const userSubscriptionRepository = new MongoUserSubscriptionRepository();
const userSubscriptionPaymentRepository =
    new MongoUserSubscriptionPaymentRepository();

const scheduledBookingEligibilityService =
    new ScheduledBookingEligibilityService(
        userSubscriptionRepository,
        bookingRepository
    );

export const checkBookingEligibilityController =
    new CheckBookingEligibilityController(
        new CheckScheduledBookingEligibilityUseCase(
            bookingRepository,
            scheduledBookingEligibilityService
        )
    );

const userSubscriptionSettlementHelper = new UserSubscriptionSettlementHelper(
    userRepository,
    userSubscriptionRepository,
    userSubscriptionPaymentRepository,
    transactionMapper,
    walletRepository,
    walletTransactionRepository
);

export const userSubscriptionController = new UserSubscriptionController(
    new GetActiveUserSubscriptionPlansUseCase(userSubscriptionPlanRepository),
    new GetMyUserSubscriptionUseCase(
        userSubscriptionRepository,
        userSubscriptionPaymentRepository,
        bookingRepository
    ),
    new GetUserSubscriptionHistoryUseCase(userSubscriptionPaymentRepository),
    new CreateUserSubscriptionOrderUseCase(
        userRepository,
        userSubscriptionPlanRepository,
        userSubscriptionRepository,
        userSubscriptionPaymentRepository,
        razorpayService
    ),
    new VerifyUserSubscriptionPaymentUseCase(
        userSubscriptionPaymentRepository,
        userSubscriptionRepository,
        razorpayService,
        userSubscriptionSettlementHelper
    ),
    new RecoverUserSubscriptionPaymentUseCase(
        userSubscriptionPaymentRepository,
        userSubscriptionRepository,
        razorpayService,
        userSubscriptionSettlementHelper
    )
);

export const superAdminUserSubscriptionController =
    new SuperAdminUserSubscriptionController(
        new CreateUserSubscriptionPlanUseCase(userSubscriptionPlanRepository),
        new GetUserSubscriptionPlansUseCase(userSubscriptionPlanRepository),
        new UpdateUserSubscriptionPlanUseCase(userSubscriptionPlanRepository),
        new UpdateUserSubscriptionPlanStatusUseCase(
            userSubscriptionPlanRepository
        ),
        new GetSuperAdminUserSubscribersUseCase(
            userSubscriptionRepository,
            userRepository
        ),
        new GetSuperAdminUserSubscriptionPaymentsUseCase(
            userSubscriptionPaymentRepository,
            userRepository
        )
    );

//booking

const createSlotBookingUseCase = new CreateSlotBookingUseCase(
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    mechanicScheduleRepository,
    bookingRepository,
    scheduledBookingEligibilityService,
    transactionMapper,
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
    mechanicCategoryRepository,
    mechanicRatingSummaryRepository,
    mechanicReviewRepository,
    ratingSummaryService
)

const createBookingReservationUseCase = new CreateBookingReservationUseCase(
    userRepository,
    vehiceRepository,
    mechanicApplicationRepository,
    mechanicScheduleRepository,
    bookingRepository,
    transactionMapper,
    scheduledBookingEligibilityService,
    mechanicCategoryRepository
)

const createPaymentOrderUseCase = new CreatePaymentOrderUseCase(
    bookingRepository,
    paymentRepository,
    razorpayService,
    scheduledBookingEligibilityService,
    mechanicApplicationRepository
)

const verifyPaymentUseCase = new VerifyPaymentUseCase(
    bookingRepository,
    paymentRepository,
    razorpayService,
    paymentSettlementHelper
)

const adminSubscriptionSettlementHelper =
    new AdminSubscriptionSettlementHelper(
        adminSubscriptionRepository,
        adminSubscriptionPaymentRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        userRepository,
        transactionMapper,
        walletRepository,
        walletTransactionRepository
    );

const getMyAdminSubscriptionUseCase = new GetMyAdminSubscriptionUseCase(
    userRepository,
    adminSubscriptionRepository,
    adminSubscriptionPaymentRepository,
    adminApplicationRepository,
    adminIdentityDocumentRepository,
    adminSubscriptionEntitlementService
);

export const adminSubscriptionController = new AdminSubscriptionController(
    getMyAdminSubscriptionUseCase,
    new GetAdminSubscriptionPaymentsUseCase(
        userRepository,
        adminSubscriptionPaymentRepository
    ),
    new CreateAdminSubscriptionOrderUseCase(
        userRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        adminSubscriptionPlanRepository,
        adminSubscriptionRepository,
        adminSubscriptionPaymentRepository,
        razorpayService,
        adminSubscriptionEntitlementService,
        logger
    ),
    new VerifyAdminSubscriptionPaymentUseCase(
        adminSubscriptionPaymentRepository,
        razorpayService,
        adminSubscriptionSettlementHelper
    ),
    new CreateAdminSubscriptionRenewalOrderUseCase(
        userRepository,
        adminSubscriptionPlanRepository,
        adminSubscriptionRepository,
        adminSubscriptionPaymentRepository,
        razorpayService,
        adminSubscriptionEntitlementService,
        logger
    ),
    new RecoverAdminSubscriptionPaymentUseCase(
        adminSubscriptionPaymentRepository,
        razorpayService,
        adminSubscriptionSettlementHelper
    )
);

const handlePaymentWebhookUseCase = new HandlePaymentWebhookUseCase(
    bookingRepository,
    paymentRepository,
    razorpayService,
    paymentSettlementHelper,
    emergencyPaymentRepository,
    emergencyPaymentSettlementHelper,
    adminSubscriptionPaymentRepository,
    adminSubscriptionSettlementHelper,
    userSubscriptionPaymentRepository,
    userSubscriptionSettlementHelper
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

const createAdminSubscriptionPlanUseCase =
    new CreateAdminSubscriptionPlanUseCase(adminSubscriptionPlanRepository);

const updateAdminSubscriptionPlanUseCase =
    new UpdateAdminSubscriptionPlanUseCase(adminSubscriptionPlanRepository);

const updateAdminSubscriptionPlanStatusUseCase =
    new UpdateAdminSubscriptionPlanStatusUseCase(
        adminSubscriptionPlanRepository
    );

const getAdminSubscriptionPlansUseCase = new GetAdminSubscriptionPlansUseCase(
    adminSubscriptionPlanRepository
);

const getAdminSubscriptionPlanByIdUseCase =
    new GetAdminSubscriptionPlanByIdUseCase(adminSubscriptionPlanRepository);

const getActiveAdminSubscriptionPlansUseCase =
    new GetActiveAdminSubscriptionPlansUseCase(
        adminSubscriptionPlanRepository
    );

export const adminSubscriptionPlanController =
    new AdminSubscriptionPlanController(
        createAdminSubscriptionPlanUseCase,
        updateAdminSubscriptionPlanUseCase,
        updateAdminSubscriptionPlanStatusUseCase,
        getAdminSubscriptionPlansUseCase,
        getAdminSubscriptionPlanByIdUseCase,
        getActiveAdminSubscriptionPlansUseCase
    );

const adminIdentityScanConfig = resolveAdminIdentityScanConfig();

const adminDocumentUploadRateLimiter = new RedisAdminDocumentUploadRateLimiter(
    undefined,
    logger
);

const uploadAdminIdentityDocumentUseCase =
    new UploadAdminIdentityDocumentUseCase(
        userRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        s3StorageService,
        adminDocumentUploadRateLimiter,
        adminIdentityScanConfig,
        logger
    );

const submitAdminApplicationUseCase = new SubmitAdminApplicationUseCase(
    userRepository,
    adminApplicationRepository,
    adminIdentityDocumentRepository,
    transactionMapper,
    adminIdentityScanConfig
);

const getMyAdminApplicationUseCase = new GetMyAdminApplicationUseCase(
    userRepository,
    adminApplicationRepository,
    adminIdentityDocumentRepository
);

const getAdminApplicationHistoryUseCase =
    new GetAdminApplicationHistoryUseCase(
        userRepository,
        adminApplicationRepository
    );

const withdrawAdminApplicationUseCase = new WithdrawAdminApplicationUseCase(
    userRepository,
    adminApplicationRepository
);

export const identityDocumentVerificationService: IIdentityDocumentVerificationService =
    adminIdentityScanConfig.provider === "guardduty"
        ? new GuardDutyIdentityDocumentVerificationService(
              adminIdentityDocumentRepository,
              s3StorageService,
              {
                  documentUrlTtlSeconds:
                      adminIdentityScanConfig.documentUrlTtlSeconds,
                  allowS3TagSync: adminIdentityScanConfig.allowS3TagSync,
              }
          )
        : adminIdentityScanConfig.provider === "manual"
          ? new ManualIdentityDocumentVerificationService(s3StorageService, {
                documentUrlTtlSeconds:
                    adminIdentityScanConfig.documentUrlTtlSeconds,
            })
          : new FailClosedIdentityDocumentVerificationService();

const getAdminIdentityDocumentAccessUseCase =
    new GetAdminIdentityDocumentAccessUseCase(
        userRepository,
        adminIdentityDocumentRepository,
        s3StorageService,
        undefined,
        identityDocumentVerificationService
    );

const getAdminApplicationConfigUseCase =
    new GetAdminApplicationConfigUseCase(
        userRepository,
        adminIdentityScanConfig
    );

export const adminApplicationController = new AdminApplicationController(
    uploadAdminIdentityDocumentUseCase,
    submitAdminApplicationUseCase,
    getMyAdminApplicationUseCase,
    getAdminApplicationHistoryUseCase,
    withdrawAdminApplicationUseCase,
    getAdminIdentityDocumentAccessUseCase,
    getAdminApplicationConfigUseCase
);

const csrfSecurityConfig = resolveCsrfConfig();

export const corsAllowedOrigins = resolveCorsAllowedOrigins();

export const csrfTokenService = new HmacCsrfTokenService(
    csrfSecurityConfig.secret,
    csrfSecurityConfig.ttlSeconds
);

export const csrfSessionContextResolver = new CsrfSessionContextResolver(
    tokenService,
    csrfSecurityConfig.isProduction
);

export const csrfController = new CsrfController(
    csrfTokenService,
    csrfSessionContextResolver,
    cookieService,
    corsAllowedOrigins,
    csrfSecurityConfig.ttlSeconds * 1000,
    csrfSecurityConfig.isProduction
);

export const originValidationMiddleware =
    createOriginValidationMiddleware(corsAllowedOrigins);

export const csrfProtectionMiddleware = createCsrfProtectionMiddleware(
    csrfTokenService,
    csrfSessionContextResolver
);

export const socketAllowRequest =
    createSocketAllowRequest(corsAllowedOrigins);

const getSuperAdminApplicationsUseCase =
    new GetSuperAdminApplicationsUseCase(
        userRepository,
        adminApplicationRepository
    );

const getSuperAdminApplicationStatsUseCase =
    new GetSuperAdminApplicationStatsUseCase(
        userRepository,
        adminApplicationRepository
    );

const getSuperAdminApplicationDetailsUseCase =
    new GetSuperAdminApplicationDetailsUseCase(
        userRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        identityDocumentVerificationService
    );

const getSuperAdminApplicationHistoryUseCase =
    new GetSuperAdminApplicationHistoryUseCase(
        userRepository,
        adminApplicationRepository
    );

const getSuperAdminApplicationDocumentAccessUseCase =
    new GetSuperAdminApplicationDocumentAccessUseCase(
        userRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        identityDocumentVerificationService
    );

const approveAdminApplicationUseCase = new ApproveAdminApplicationUseCase(
    userRepository,
    adminApplicationRepository,
    adminIdentityDocumentRepository,
    identityDocumentVerificationService
);

const rejectAdminApplicationUseCase = new RejectAdminApplicationUseCase(
    userRepository,
    adminApplicationRepository
);

const verifyAdminApplicationIdentityUseCase =
    new VerifyAdminApplicationIdentityUseCase(
        userRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        identityDocumentVerificationService
    );

const rescanAdminApplicationDocumentUseCase =
    new RescanAdminApplicationDocumentUseCase(
        userRepository,
        adminApplicationRepository,
        adminIdentityDocumentRepository,
        s3StorageService,
        adminIdentityScanConfig.provider === "guardduty"
    );

const processGuardDutyScanResultUseCase =
    new ProcessGuardDutyScanResultUseCase(adminIdentityDocumentRepository, {
        ...(adminIdentityScanConfig.guardDutyWebhookSecret
            ? { webhookSecret: adminIdentityScanConfig.guardDutyWebhookSecret }
            : {}),
        expectedBucketName: s3Config.bucketName,
        expectedRegion: s3Config.region,
        ...(adminIdentityScanConfig.expectedAwsAccountId
            ? {
                  expectedAwsAccountId:
                      adminIdentityScanConfig.expectedAwsAccountId,
              }
            : {}),
    });

export const guardDutyWebhookController = new GuardDutyWebhookController(
    processGuardDutyScanResultUseCase
);

export const superAdminApplicationController =
    new SuperAdminApplicationController(
        getSuperAdminApplicationsUseCase,
        getSuperAdminApplicationStatsUseCase,
        getSuperAdminApplicationDetailsUseCase,
        getSuperAdminApplicationHistoryUseCase,
        getSuperAdminApplicationDocumentAccessUseCase,
        approveAdminApplicationUseCase,
        rejectAdminApplicationUseCase,
        verifyAdminApplicationIdentityUseCase,
        rescanAdminApplicationDocumentUseCase
    );

const getAdminUseCase = new GetAdminUseCase(
    superAdminRepository,
    userRepository,
    adminSubscriptionEntitlementService
);

const getSuperAdminSubscriptionStatsUseCase =
    new GetSuperAdminSubscriptionStatsUseCase(
        userRepository,
        superAdminRepository,
        adminSubscriptionPaymentRepository,
        walletRepository,
        walletTransactionRepository
    );

const getSuperAdminAdminDetailsUseCase =
    new GetSuperAdminAdminDetailsUseCase(
        userRepository,
        superAdminRepository,
        adminSubscriptionPaymentRepository,
        adminSubscriptionEntitlementService
    );

const getSuperAdminAdminPaymentsUseCase =
    new GetSuperAdminAdminPaymentsUseCase(
        userRepository,
        adminSubscriptionPaymentRepository
    );

const suspendAdminUseCase = new SuspendAdminUseCase(
    userRepository,
    adminSubscriptionRepository,
    adminSubscriptionPaymentRepository,
    adminSubscriptionEntitlementService,
    adminJobMonitorNotifier
);

const restoreAdminUseCase = new RestoreAdminUseCase(
    userRepository,
    adminSubscriptionRepository,
    adminSubscriptionPaymentRepository,
    adminSubscriptionEntitlementService
);

const getSuperAdminSubscriptionPaymentsUseCase =
    new GetSuperAdminSubscriptionPaymentsUseCase(
        userRepository,
        adminSubscriptionPaymentRepository
    );

const getSuperAdminSubscriptionPaymentDetailsUseCase =
    new GetSuperAdminSubscriptionPaymentDetailsUseCase(
        userRepository,
        adminSubscriptionPaymentRepository
    );

export const superAdminController = new SuperAdminController(
    getAdminUseCase,
    getSuperAdminSubscriptionStatsUseCase,
    getSuperAdminAdminDetailsUseCase,
    getSuperAdminAdminPaymentsUseCase,
    suspendAdminUseCase,
    restoreAdminUseCase,
    getSuperAdminSubscriptionPaymentsUseCase,
    getSuperAdminSubscriptionPaymentDetailsUseCase
);

const aiRateLimitConfig = resolveAiRateLimitConfig();
const aiConversationConfig = resolveAiConversationConfig();
const vehicleAssistantService = new GeminiVehicleAssistantService(
    undefined,
    logger
);
const aiConversationStore = new RedisAiConversationStore(undefined, logger);
const aiAssistantRateLimiter = new RedisAiAssistantRateLimiter(
    undefined,
    logger,
    aiRateLimitConfig.maxRequests,
    aiRateLimitConfig.windowMs
);
const vehicleSafetyRuleEvaluator = new VehicleSafetyRuleEvaluator();
const analyzeVehicleProblemUseCase = new AnalyzeVehicleProblemUseCase(
    vehiceRepository,
    mechanicCategoryRepository,
    vehicleAssistantService,
    aiConversationStore,
    aiAssistantRateLimiter,
    vehicleSafetyRuleEvaluator,
    logger,
    aiConversationConfig
);
export const vehicleAssistantController = new VehicleAssistantController(
    analyzeVehicleProblemUseCase
);

const getUserDashboardUseCase = new GetUserDashboardUseCase(
    vehiceRepository,
    bookingRepository,
    emergencyRequestRepository,
    paymentRepository,
    emergencyPaymentRepository,
    userRepository,
    s3StorageService,
    emergencyInspectionRepository,
    emergencyEstimateRepository,
    emergencyRepairRepository
);

export const userDashboardController = new UserDashboardController(
    getUserDashboardUseCase
);

const reviewRateLimitConfig = resolveReviewRateLimitConfig();
const reviewReportRateLimitConfig = resolveReviewReportRateLimitConfig();
const reviewRateLimiter = new RedisReviewRateLimiter(
    undefined,
    logger,
    reviewRateLimitConfig.maxAttempts,
    reviewRateLimitConfig.windowMs,
    reviewReportRateLimitConfig.maxAttempts,
    reviewReportRateLimitConfig.windowMs
);

const submitServiceReviewUseCase = new SubmitServiceReviewUseCase(
    reviewEligibilityService,
    mechanicReviewRepository,
    ratingSummaryService,
    reviewTransactionManager,
    reviewRateLimiter
);

const getServiceReviewEligibilityUseCase =
    new GetServiceReviewEligibilityUseCase(
        reviewEligibilityService,
        userRepository,
        mechanicApplicationRepository
    );

const editServiceReviewUseCase = new EditServiceReviewUseCase(
    mechanicReviewRepository,
    ratingSummaryService,
    reviewTransactionManager
);

const getPublicMechanicReviewsUseCase = new GetPublicMechanicReviewsUseCase(
    userRepository,
    mechanicApplicationRepository,
    mechanicReviewRepository,
    ratingSummaryService
);

export const customerReviewController = new CustomerReviewController(
    submitServiceReviewUseCase,
    getServiceReviewEligibilityUseCase,
    editServiceReviewUseCase,
    getPublicMechanicReviewsUseCase
);

const getMechanicRatingDashboardUseCase = new GetMechanicRatingDashboardUseCase(
    userRepository,
    mechanicApplicationRepository,
    mechanicReviewRepository,
    mechanicReviewReportRepository,
    ratingSummaryService
);

const getMechanicOwnReviewsUseCase = new GetMechanicOwnReviewsUseCase(
    userRepository,
    mechanicApplicationRepository,
    mechanicReviewRepository,
    ratingSummaryService
);

export const mechanicReviewController = new MechanicReviewController(
    getMechanicRatingDashboardUseCase,
    getMechanicOwnReviewsUseCase
);

const submitReviewReportUseCase = new SubmitReviewReportUseCase(
    mechanicReviewRepository,
    mechanicReviewReportRepository,
    reviewRateLimiter
);

const getMyReviewReportsUseCase = new GetMyReviewReportsUseCase(
    mechanicReviewReportRepository
);

export const reviewReportController = new ReviewReportController(
    submitReviewReportUseCase,
    getMyReviewReportsUseCase
);

const getAdminReviewStatisticsUseCase = new GetAdminReviewStatisticsUseCase(
    mechanicReviewRepository,
    mechanicReviewReportRepository
);

const getAdminReviewsUseCase = new GetAdminReviewsUseCase(
    mechanicReviewRepository,
    mechanicReviewReportRepository,
    userRepository,
    mechanicApplicationRepository
);

const getAdminReviewDetailsUseCase = new GetAdminReviewDetailsUseCase(
    mechanicReviewRepository,
    mechanicReviewReportRepository,
    userRepository,
    mechanicApplicationRepository
);

const getAdminReviewReportsUseCase = new GetAdminReviewReportsUseCase(
    mechanicReviewReportRepository,
    mechanicReviewRepository,
    userRepository
);

const dismissReviewReportUseCase = new DismissReviewReportUseCase(
    mechanicReviewReportRepository,
    ratingSummaryService,
    reviewTransactionManager
);

const resolveReviewReportUseCase = new ResolveReviewReportUseCase(
    mechanicReviewReportRepository,
    mechanicReviewRepository,
    ratingSummaryService,
    reviewTransactionManager
);

const hideMechanicReviewUseCase = new HideMechanicReviewUseCase(
    mechanicReviewRepository,
    mechanicReviewReportRepository,
    ratingSummaryService,
    reviewTransactionManager
);

const restoreMechanicReviewUseCase = new RestoreMechanicReviewUseCase(
    mechanicReviewRepository,
    ratingSummaryService,
    reviewTransactionManager
);

const getReviewModerationHistoryUseCase =
    new GetReviewModerationHistoryUseCase(
        mechanicReviewRepository,
        userRepository
    );

export const adminReviewController = new AdminReviewController(
    getAdminReviewStatisticsUseCase,
    getAdminReviewsUseCase,
    getAdminReviewDetailsUseCase,
    getAdminReviewReportsUseCase,
    dismissReviewReportUseCase,
    resolveReviewReportUseCase,
    hideMechanicReviewUseCase,
    restoreMechanicReviewUseCase,
    getReviewModerationHistoryUseCase
);

// Customer Complaint & Mechanic Disciplinary System
export const complaintRepository = new MongoComplaintRepository();

const uploadComplaintEvidenceUseCase = new UploadComplaintEvidenceUseCase(
    s3StorageService
);

const createComplaintUseCase = new CreateComplaintUseCase(
    complaintRepository,
    userRepository,
    emergencyRequestRepository,
    bookingRepository,
    s3StorageService,
    complaintNotificationService
);

const getCustomerComplaintsUseCase = new GetCustomerComplaintsUseCase(
    complaintRepository,
    userRepository
);

const getCustomerComplaintDetailsUseCase =
    new GetCustomerComplaintDetailsUseCase(
        complaintRepository,
        userRepository,
        s3StorageService
    );

const getMechanicComplaintsUseCase = new GetMechanicComplaintsUseCase(
    complaintRepository
);

const getMechanicComplaintDetailsUseCase =
    new GetMechanicComplaintDetailsUseCase(
        complaintRepository,
        s3StorageService
    );

const submitMechanicResponseUseCase = new SubmitMechanicResponseUseCase(
    complaintRepository,
    s3StorageService,
    complaintNotificationService
);

const getMechanicDisciplinaryStatusUseCase =
    new GetMechanicDisciplinaryStatusUseCase(
        mechanicApplicationRepository,
        complaintRepository
    );

const getAdminComplaintsUseCase = new GetAdminComplaintsUseCase(
    complaintRepository,
    userRepository
);

const getAdminComplaintDetailsUseCase = new GetAdminComplaintDetailsUseCase(
    complaintRepository,
    userRepository,
    mechanicApplicationRepository,
    emergencyRequestRepository,
    emergencyPaymentRepository,
    bookingRepository,
    paymentRepository,
    s3StorageService
);

const claimComplaintInvestigationUseCase =
    new ClaimComplaintInvestigationUseCase(
        complaintRepository,
        userRepository,
        mechanicApplicationRepository,
        emergencyRequestRepository,
        emergencyPaymentRepository,
        bookingRepository,
        paymentRepository,
        adminSubscriptionEntitlementService,
        s3StorageService,
        complaintNotificationService
    );

const requestMechanicResponseUseCase = new RequestMechanicResponseUseCase(
    complaintRepository,
    userRepository,
    mechanicApplicationRepository,
    emergencyRequestRepository,
    emergencyPaymentRepository,
    bookingRepository,
    paymentRepository,
    adminSubscriptionEntitlementService,
    s3StorageService,
    complaintNotificationService
);

const resolveComplaintUseCase = new ResolveComplaintUseCase(
    complaintRepository,
    userRepository,
    mechanicApplicationRepository,
    emergencyRequestRepository,
    emergencyPaymentRepository,
    bookingRepository,
    paymentRepository,
    adminSubscriptionEntitlementService,
    transactionMapper,
    s3StorageService,
    complaintNotificationService
);

export const complaintController = new ComplaintController(
    uploadComplaintEvidenceUseCase,
    createComplaintUseCase,
    getCustomerComplaintsUseCase,
    getCustomerComplaintDetailsUseCase,
    getMechanicComplaintsUseCase,
    getMechanicComplaintDetailsUseCase,
    submitMechanicResponseUseCase,
    getMechanicDisciplinaryStatusUseCase,
    getAdminComplaintsUseCase,
    getAdminComplaintDetailsUseCase,
    claimComplaintInvestigationUseCase,
    requestMechanicResponseUseCase,
    resolveComplaintUseCase
);

const adminDashboardRepository = new MongoAdminDashboardRepository();
const getAdminDashboardUseCase = new GetAdminDashboardUseCase(
    adminDashboardRepository,
    userRepository,
    getMyAdminSubscriptionUseCase,
    complaintRepository
);
export const adminDashboardController = new AdminDashboardController(
    getAdminDashboardUseCase
);

const mechanicDashboardRepository = new MongoMechanicDashboardRepository();
const getMechanicDashboardUseCase = new GetMechanicDashboardUseCase(
    mechanicDashboardRepository,
    bookingRepository,
    userRepository,
    vehiceRepository,
    walletRepository,
    mechanicScheduleRepository,
    mechanicCategoryRepository
);
export const mechanicDashboardController = new MechanicDashboardController(
    getMechanicDashboardUseCase
);



