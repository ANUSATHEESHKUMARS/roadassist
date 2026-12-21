import type {
    ComplaintAuditEntry,
    ComplaintCategory,
    ComplaintServiceType,
    ComplaintStatus,
} from "../../../domain/complaint/ComplaintTypes.js";
import type { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import type { IComplaintRepository } from "../../../domain/repositories/IComplaintRepository.js";
import type { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type { IEmergencyPaymentRepository } from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IPaymentRepository } from "../../../domain/repositories/IPaymentRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    AdminComplaintDetailDto,
    AdminComplaintListResponseDto,
    RequestMechanicResponseDto,
    ResolveComplaintDto,
    ResolveComplaintResponseDto,
} from "../../dtos/complaint/ComplaintDtos.js";
import type { IAdminSubscriptionEntitlementService } from "../../interfaces/adminSubscription/IAdminSubscriptionEntitlementService.js";
import type { IComplaintNotificationService } from "../../interfaces/complaint/IComplaintNotificationService.js";
import type {
    IClaimComplaintInvestigationUseCase,
    IGetAdminComplaintDetailsUseCase,
    IGetAdminComplaintsUseCase,
    IRequestMechanicResponseUseCase,
    IResolveComplaintUseCase,
} from "../../interfaces/complaint/IComplaintUseCases.js";
import {
    toAdminDetailDto,
    toAdminListItemDto,
} from "../../services/ComplaintViewBuilder.js";
import { MechanicOperationalEligibilityService } from "../../services/MechanicOperationalEligibilityService.js";
import { ComplaintValidator } from "../../validators/ComplaintValidator.js";
import type { User } from "../../../domain/User/entities/User.js";
import type { EmergencyPayment } from "../../../domain/User/entities/EmergencyWorkflow.js";
import type { EmergencyRequest } from "../../../domain/User/entities/EmergencyRequest.js";
import type { Booking } from "../../../domain/User/entities/Booking.js";
import type { Payment } from "../../../domain/User/entities/Payment.js";
import type { Complaint } from "../../../domain/complaint/Complaint.js";
import type { MechanicApplication } from "../../../domain/User/entities/MechanicApplication.js";
import type { IMechanicDisciplinaryRepository } from "../../../domain/repositories/IMechanicDisciplinaryRepository.js";
import type { EvaluatedDisciplinaryAction } from "../../services/MechanicDisciplinaryPolicyService.js";

async function checkAdminOperationalTakeover(params: {
    assignedAdminId: string | undefined;
    requestingAdminId: string;
    userRepository: IUserRepository;
    adminEntitlementService: IAdminSubscriptionEntitlementService;
    now: Date;
}): Promise<{ allowed: boolean; isReassignment: boolean }> {
    const {
        assignedAdminId,
        requestingAdminId,
        userRepository,
        adminEntitlementService,
    } = params;

    if (!assignedAdminId || assignedAdminId === requestingAdminId) {
        return { allowed: true, isReassignment: false };
    }

    const previousAdmin = await userRepository.findById(assignedAdminId);
    if (
        !previousAdmin ||
        previousAdmin.status !== "active" ||
        !previousAdmin.roles.includes("admin")
    ) {
        return { allowed: true, isReassignment: true };
    }

    const entitlement =
        await adminEntitlementService.evaluateEntitlement(previousAdmin);
    if (!entitlement.entitled) {
        return { allowed: true, isReassignment: true };
    }

    return { allowed: false, isReassignment: false };
}

async function loadFullAdminComplaintDetail(params: {
    complaintId: string;
    complaintRepository: IComplaintRepository;
    userRepository: IUserRepository;
    mechanicApplicationRepository: IMechanicApplicationRepository | IMechanicDisciplinaryRepository;
    emergencyRequestRepository: IEmergencyRequestRepository;
    emergencyPaymentRepository: IEmergencyPaymentRepository;
    bookingRepository: IBookingRepository;
    paymentRepository: IPaymentRepository;
    fileStorageService?: IFileStorageService;
}): Promise<AdminComplaintDetailDto> {
    const complaint = await params.complaintRepository.findById(
        params.complaintId
    );
    if (!complaint) {
        throw new NotfoundError("Complaint not found", "COMPLAINT_NOT_FOUND");
    }

    const actorIds = new Set<string>([
        complaint.customerId,
        complaint.mechanicId,
        ...(complaint.assignedAdminId ? [complaint.assignedAdminId] : []),
        ...(complaint.reviewingAdminId ? [complaint.reviewingAdminId] : []),
        ...complaint.investigationHistory.map((h) => h.actorId),
    ]);

    const [
        users,
        mechanicApplication,
        previousViolations,
        emergencyRequest,
        emergencyPayment,
        booking,
        bookingPayment,
    ]: [
        User[],
        MechanicApplication | null,
        Complaint[],
        EmergencyRequest | null,
        EmergencyPayment | null,
        Booking | null,
        Payment | null,
    ] = await Promise.all([
        params.userRepository.findByIds(Array.from(actorIds)),
        params.mechanicApplicationRepository.findByUserId(complaint.mechanicId),
        params.complaintRepository.findVerifiedViolationsByMechanic(
            complaint.mechanicId
        ),
        complaint.serviceType === "emergency"
            ? params.emergencyRequestRepository.findById(
                  complaint.originalServiceId
              )
            : Promise.resolve(null),
        complaint.serviceType === "emergency"
            ? params.emergencyPaymentRepository.findLatestByEmergencyRequestId(
                  complaint.originalServiceId
              )
            : Promise.resolve(null),
        complaint.serviceType === "scheduled"
            ? params.bookingRepository.findById(complaint.originalServiceId)
            : Promise.resolve(null),
        complaint.serviceType === "scheduled"
            ? params.paymentRepository.findLatestByBookingId(
                  complaint.originalServiceId
              )
            : Promise.resolve(null),
    ]);

    const userMap = new Map<string, User>(
        users
            .filter((u): u is User & { userId: string } => Boolean(u.userId))
            .map((u) => [u.userId, u])
    );

    return toAdminDetailDto({
        complaint,
        userMap,
        mechanicApplication,
        previousViolations,
        emergencyRequest,
        emergencyPayment,
        booking,
        bookingPayment,
        ...(params.fileStorageService !== undefined
            ? { fileStorageService: params.fileStorageService }
            : {}),
    });
}

export class GetAdminComplaintsUseCase implements IGetAdminComplaintsUseCase {
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(query: {
        status?: ComplaintStatus;
        category?: ComplaintCategory;
        serviceType?: ComplaintServiceType;
        assignedAdminId?: string;
        unassignedOnly?: boolean;
        mechanicId?: string;
        search?: string;
        fromDate?: string;
        toDate?: string;
        page?: number;
        limit?: number;
    }): Promise<AdminComplaintListResponseDto> {
        const { page, limit } = ComplaintValidator.validatePagination(
            query.page,
            query.limit
        );

        const status =
            query.status !== undefined
                ? ComplaintValidator.validateStatus(query.status)
                : undefined;
        const category =
            query.category !== undefined
                ? ComplaintValidator.validateCategory(query.category)
                : undefined;
        const serviceType =
            query.serviceType !== undefined
                ? ComplaintValidator.validateServiceType(query.serviceType)
                : undefined;

        const assignedAdminId = query.assignedAdminId
            ? ComplaintValidator.validateObjectId(
                  query.assignedAdminId,
                  "assigned admin ID"
              )
            : undefined;
        const mechanicId = query.mechanicId
            ? ComplaintValidator.validateObjectId(
                  query.mechanicId,
                  "mechanic ID"
              )
            : undefined;

        let fromDate: Date | undefined;
        if (query.fromDate) {
            const parsed = new Date(query.fromDate);
            if (!Number.isNaN(parsed.getTime())) {
                fromDate = parsed;
            }
        }
        let toDate: Date | undefined;
        if (query.toDate) {
            const parsed = new Date(query.toDate);
            if (!Number.isNaN(parsed.getTime())) {
                parsed.setUTCHours(23, 59, 59, 999);
                toDate = parsed;
            }
        }

        const [{ items, pagination }, stats] = await Promise.all([
            this.complaintRepository.findForAdmin({
                ...(status !== undefined ? { status } : {}),
                ...(category !== undefined ? { category } : {}),
                ...(serviceType !== undefined ? { serviceType } : {}),
                ...(assignedAdminId !== undefined ? { assignedAdminId } : {}),
                ...(query.unassignedOnly !== undefined
                    ? { unassignedOnly: query.unassignedOnly }
                    : {}),
                ...(mechanicId !== undefined ? { mechanicId } : {}),
                ...(query.search?.trim()
                    ? { search: query.search.trim() }
                    : {}),
                ...(fromDate !== undefined ? { fromDate } : {}),
                ...(toDate !== undefined ? { toDate } : {}),
                page,
                limit,
            }),
            this.complaintRepository.getAdminStats(),
        ]);

        const userIds = new Set<string>();
        for (const item of items) {
            userIds.add(item.customerId);
            userIds.add(item.mechanicId);
            if (item.assignedAdminId) {
                userIds.add(item.assignedAdminId);
            }
        }

        const users = await this.userRepository.findByIds(Array.from(userIds));
        const userMap = new Map(
            users.filter((u) => u.userId).map((u) => [u.userId!, u])
        );

        return {
            items: items.map((item) => toAdminListItemDto(item, userMap)),
            stats,
            pagination,
        };
    }
}

export class GetAdminComplaintDetailsUseCase
    implements IGetAdminComplaintDetailsUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly bookingRepository: IBookingRepository,
        private readonly paymentRepository: IPaymentRepository,
        private readonly fileStorageService?: IFileStorageService
    ) {}

    async execute(complaintId: string): Promise<AdminComplaintDetailDto> {
        const validId = ComplaintValidator.validateObjectId(
            complaintId,
            "complaint ID"
        );
        return loadFullAdminComplaintDetail({
            complaintId: validId,
            complaintRepository: this.complaintRepository,
            userRepository: this.userRepository,
            mechanicApplicationRepository: this.mechanicApplicationRepository,
            emergencyRequestRepository: this.emergencyRequestRepository,
            emergencyPaymentRepository: this.emergencyPaymentRepository,
            bookingRepository: this.bookingRepository,
            paymentRepository: this.paymentRepository,
            ...(this.fileStorageService !== undefined
                ? { fileStorageService: this.fileStorageService }
                : {}),
        });
    }
}

export class ClaimComplaintInvestigationUseCase
    implements IClaimComplaintInvestigationUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly bookingRepository: IBookingRepository,
        private readonly paymentRepository: IPaymentRepository,
        private readonly adminEntitlementService: IAdminSubscriptionEntitlementService,
        private readonly fileStorageService?: IFileStorageService,
        private readonly notificationService?: IComplaintNotificationService
    ) {}

    async execute(
        complaintId: string,
        adminId: string
    ): Promise<AdminComplaintDetailDto> {
        if (!adminId || !adminId.trim()) {
            throw new UnauthorizedError("Admin authentication required");
        }
        await this.adminEntitlementService.assertAdminEntitlement(adminId);

        const validId = ComplaintValidator.validateObjectId(
            complaintId,
            "complaint ID"
        );
        const existing = await this.complaintRepository.findById(validId);
        if (!existing) {
            throw new NotfoundError(
                "Complaint not found",
                "COMPLAINT_NOT_FOUND"
            );
        }
        if (existing.isResolved()) {
            throw new ConflictError(
                "Complaint has already been resolved",
                "COMPLAINT_ALREADY_RESOLVED"
            );
        }

        const now = new Date();
        let claimed = existing;

        if (existing.status === "pending" && !existing.assignedAdminId) {
            const updated =
                await this.complaintRepository.claimForInvestigation({
                    complaintId: validId,
                    adminId,
                    now,
                    auditEntry: {
                        action: "claimed",
                        actorId: adminId,
                        actorRole: "admin",
                        timestamp: now,
                    },
                });
            if (!updated) {
                throw new ConflictError(
                    "Complaint has already been claimed by another administrator",
                    "COMPLAINT_ALREADY_CLAIMED"
                );
            }
            claimed = updated;
        } else if (existing.assignedAdminId !== adminId) {
            const takeover = await checkAdminOperationalTakeover({
                assignedAdminId: existing.assignedAdminId,
                requestingAdminId: adminId,
                userRepository: this.userRepository,
                adminEntitlementService: this.adminEntitlementService,
                now,
            });
            if (!takeover.allowed) {
                throw new ConflictError(
                    "Complaint is already under active investigation by another administrator",
                    "COMPLAINT_ALREADY_CLAIMED"
                );
            }

            const reassigned =
                await this.complaintRepository.claimForInvestigation({
                    complaintId: validId,
                    adminId,
                    now,
                    ...(existing.assignedAdminId !== undefined
                        ? { expectedAssignedAdminId: existing.assignedAdminId }
                        : {}),
                    auditEntry: {
                        action: "reassigned",
                        actorId: adminId,
                        actorRole: "admin",
                        note: "Audited reassignment: previous assigned admin lost operational access",
                        timestamp: now,
                    },
                });
            if (!reassigned) {
                throw new ConflictError(
                    "Complaint assignment state changed concurrently",
                    "COMPLAINT_STATE_CONFLICT"
                );
            }
            claimed = reassigned;
        }

        if (this.notificationService) {
            await this.notificationService
                .notifyInvestigationClaimed(claimed)
                .catch(() => undefined);
        }

        return loadFullAdminComplaintDetail({
            complaintId: validId,
            complaintRepository: this.complaintRepository,
            userRepository: this.userRepository,
            mechanicApplicationRepository: this.mechanicApplicationRepository,
            emergencyRequestRepository: this.emergencyRequestRepository,
            emergencyPaymentRepository: this.emergencyPaymentRepository,
            bookingRepository: this.bookingRepository,
            paymentRepository: this.paymentRepository,
            ...(this.fileStorageService !== undefined
                ? { fileStorageService: this.fileStorageService }
                : {}),
        });
    }
}

export class RequestMechanicResponseUseCase
    implements IRequestMechanicResponseUseCase
{
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicApplicationRepository: IMechanicApplicationRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly bookingRepository: IBookingRepository,
        private readonly paymentRepository: IPaymentRepository,
        private readonly adminEntitlementService: IAdminSubscriptionEntitlementService,
        private readonly fileStorageService?: IFileStorageService,
        private readonly notificationService?: IComplaintNotificationService
    ) {}

    async execute(
        complaintId: string,
        adminId: string,
        dto: RequestMechanicResponseDto
    ): Promise<AdminComplaintDetailDto> {
        if (!adminId || !adminId.trim()) {
            throw new UnauthorizedError("Admin authentication required");
        }
        await this.adminEntitlementService.assertAdminEntitlement(adminId);

        const validId = ComplaintValidator.validateObjectId(
            complaintId,
            "complaint ID"
        );
        const note = ComplaintValidator.validateResponseRequestNote(dto.note);
        const existing = await this.complaintRepository.findById(validId);

        if (!existing) {
            throw new NotfoundError(
                "Complaint not found",
                "COMPLAINT_NOT_FOUND"
            );
        }
        if (existing.isResolved()) {
            throw new ConflictError(
                "Cannot request mechanic response for a resolved complaint",
                "COMPLAINT_ALREADY_RESOLVED"
            );
        }
        if (existing.status === "awaiting_mechanic_response") {
            throw new ConflictError(
                "Mechanic response has already been requested",
                "RESPONSE_ALREADY_REQUESTED"
            );
        }

        const now = new Date();
        const takeover = await checkAdminOperationalTakeover({
            assignedAdminId: existing.assignedAdminId,
            requestingAdminId: adminId,
            userRepository: this.userRepository,
            adminEntitlementService: this.adminEntitlementService,
            now,
        });
        if (!takeover.allowed) {
            throw new ForbiddenError(
                "This complaint is currently assigned to another active administrator",
                "COMPLAINT_ASSIGNED_TO_OTHER_ADMIN"
            );
        }

        const updated =
            await this.complaintRepository.requestMechanicResponse({
                complaintId: validId,
                adminId,
                ...(note !== undefined ? { note } : {}),
                now,
                auditEntry: {
                    action: "response_requested",
                    actorId: adminId,
                    actorRole: "admin",
                    ...(note !== undefined ? { note } : {}),
                    timestamp: now,
                },
                ...(takeover.isReassignment
                    ? {
                          reassignmentAuditEntry: {
                              action: "reassigned",
                              actorId: adminId,
                              actorRole: "admin",
                              note: "Audited takeover: previous assigned admin lost operational access",
                              timestamp: now,
                          },
                      }
                    : {}),
            });

        if (!updated) {
            throw new ConflictError(
                "Complaint state changed concurrently",
                "COMPLAINT_STATE_CONFLICT"
            );
        }

        if (this.notificationService) {
            await this.notificationService
                .notifyMechanicResponseRequested(updated)
                .catch(() => undefined);
        }

        return loadFullAdminComplaintDetail({
            complaintId: validId,
            complaintRepository: this.complaintRepository,
            userRepository: this.userRepository,
            mechanicApplicationRepository: this.mechanicApplicationRepository,
            emergencyRequestRepository: this.emergencyRequestRepository,
            emergencyPaymentRepository: this.emergencyPaymentRepository,
            bookingRepository: this.bookingRepository,
            paymentRepository: this.paymentRepository,
            ...(this.fileStorageService !== undefined
                ? { fileStorageService: this.fileStorageService }
                : {}),
        });
    }
}

export class ResolveComplaintUseCase implements IResolveComplaintUseCase {
    constructor(
        private readonly complaintRepository: IComplaintRepository,
        private readonly userRepository: IUserRepository,
        private readonly mechanicDisciplinaryRepository: IMechanicDisciplinaryRepository,
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly bookingRepository: IBookingRepository,
        private readonly paymentRepository: IPaymentRepository,
        private readonly adminEntitlementService: IAdminSubscriptionEntitlementService,
        private readonly transactionManager: ITransactionManager,
        private readonly fileStorageService?: IFileStorageService,
        private readonly notificationService?: IComplaintNotificationService
    ) {}

    async execute(
        complaintId: string,
        adminId: string,
        dto: ResolveComplaintDto
    ): Promise<ResolveComplaintResponseDto> {
        if (!adminId || !adminId.trim()) {
            throw new UnauthorizedError("Admin authentication required");
        }
        await this.adminEntitlementService.assertAdminEntitlement(adminId);

        const validId = ComplaintValidator.validateObjectId(
            complaintId,
            "complaint ID"
        );
        const decision = ComplaintValidator.validateDecision(dto.decision);
        const reason = ComplaintValidator.validateDecisionReason(dto.reason);

        const now = new Date();

        const txResult = await this.transactionManager.execute(
            async (transaction) => {
                const existing = await this.complaintRepository.findById(
                    validId,
                    transaction
                );
                if (!existing) {
                    throw new NotfoundError(
                        "Complaint not found",
                        "COMPLAINT_NOT_FOUND"
                    );
                }
                if (existing.isResolved()) {
                    throw new ConflictError(
                        "Complaint has already been resolved",
                        "COMPLAINT_ALREADY_RESOLVED"
                    );
                }

                const takeover = await checkAdminOperationalTakeover({
                    assignedAdminId: existing.assignedAdminId,
                    requestingAdminId: adminId,
                    userRepository: this.userRepository,
                    adminEntitlementService: this.adminEntitlementService,
                    now,
                });
                if (!takeover.allowed) {
                    throw new ForbiddenError(
                        "This complaint is currently assigned to another active administrator",
                        "COMPLAINT_ASSIGNED_TO_OTHER_ADMIN"
                    );
                }

                const auditEntries: ComplaintAuditEntry[] = [];
                if (takeover.isReassignment) {
                    auditEntries.push({
                        action: "reassigned",
                        actorId: adminId,
                        actorRole: "admin",
                        note: "Audited takeover: previous assigned admin lost operational access",
                        timestamp: now,
                    });
                }

                if (decision === "dismissed") {
                    auditEntries.push({
                        action: "dismissed",
                        actorId: adminId,
                        actorRole: "admin",
                        note: reason,
                        timestamp: now,
                    });

                    const resolved =
                        await this.complaintRepository.resolveComplaintAtomic(
                            {
                                complaintId: validId,
                                decision: "dismissed",
                                reviewingAdminId: adminId,
                                reason,
                                now,
                                auditEntries,
                            },
                            transaction
                        );

                    if (!resolved) {
                        throw new ConflictError(
                            "Complaint state changed concurrently",
                            "COMPLAINT_ALREADY_RESOLVED"
                        );
                    }

                    const mechApp =
                        await this.mechanicDisciplinaryRepository.findByUserId(
                            existing.mechanicId,
                            transaction
                        );
                    const effectiveState =
                        MechanicOperationalEligibilityService.evaluate(
                            mechApp,
                            now
                        );

                    return {
                        resolvedComplaint: resolved,
                        evaluation: undefined as
                            | EvaluatedDisciplinaryAction
                            | undefined,
                        operationalStatus: effectiveState.effectiveStatus,
                    };
                }

                // Substantiated path: verify there is no prior substantiated strike for the same service & mechanic
                const existingStrike =
                    await this.complaintRepository.findSubstantiatedByServiceAndMechanic(
                        existing.serviceType,
                        existing.originalServiceId,
                        existing.mechanicId,
                        transaction
                    );
                if (existingStrike) {
                    throw new ConflictError(
                        "A verified disciplinary violation has already been recorded for this service and mechanic",
                        "DUPLICATE_SUBSTANTIATED_INCIDENT"
                    );
                }

                const disciplinaryResult =
                    await this.mechanicDisciplinaryRepository.applyDisciplinaryViolationAtomic(
                        {
                            mechanicId: existing.mechanicId,
                            adminId,
                            reason,
                            now,
                            transaction,
                        }
                    );

                if (!disciplinaryResult) {
                    throw new NotfoundError(
                        "Approved mechanic record could not be found for disciplinary update",
                        "MECHANIC_APPLICATION_NOT_FOUND"
                    );
                }

                const { application: updatedApp, evaluation } =
                    disciplinaryResult;

                auditEntries.push({
                    action: "substantiated",
                    actorId: adminId,
                    actorRole: "admin",
                    note: `${evaluation.action} (Violation #${evaluation.violationNumber}): ${reason}`,
                    timestamp: now,
                });

                const resolved =
                    await this.complaintRepository.resolveComplaintAtomic(
                        {
                            complaintId: validId,
                            decision: "substantiated",
                            reviewingAdminId: adminId,
                            reason,
                            now,
                            disciplinaryAction: evaluation.action,
                            violationNumber: evaluation.violationNumber,
                            ...(evaluation.suspensionStartedAt !== undefined
                                ? {
                                      suspensionStartedAt:
                                          evaluation.suspensionStartedAt,
                                  }
                                : {}),
                            ...(evaluation.suspensionEndsAt !== undefined
                                ? {
                                      suspensionEndsAt:
                                          evaluation.suspensionEndsAt,
                                  }
                                : {}),
                            auditEntries,
                        },
                        transaction
                    );

                if (!resolved) {
                    throw new ConflictError(
                        "Complaint state changed concurrently",
                        "COMPLAINT_ALREADY_RESOLVED"
                    );
                }

                const effectiveState =
                    MechanicOperationalEligibilityService.evaluate(
                        updatedApp,
                        now
                    );

                return {
                    resolvedComplaint: resolved,
                    evaluation,
                    operationalStatus: effectiveState.effectiveStatus,
                };
            }
        );

        // Emit notifications ONLY after transaction commit succeeds
        if (this.notificationService) {
            if (decision === "dismissed") {
                await this.notificationService
                    .notifyComplaintDismissed(txResult.resolvedComplaint)
                    .catch(() => undefined);
            } else if (txResult.evaluation) {
                await this.notificationService
                    .notifyComplaintSubstantiatedAndDisciplinaryApplied({
                        complaint: txResult.resolvedComplaint,
                        disciplinaryAction: txResult.evaluation.action,
                        violationNumber: txResult.evaluation.violationNumber,
                        operationalStatus: txResult.operationalStatus,
                        ...(txResult.evaluation.suspensionEndsAt !== undefined
                            ? {
                                  suspendedUntil:
                                      txResult.evaluation.suspensionEndsAt,
                              }
                            : {}),
                    })
                    .catch(() => undefined);
            }
        }

        const detail = await loadFullAdminComplaintDetail({
            complaintId: validId,
            complaintRepository: this.complaintRepository,
            userRepository: this.userRepository,
            mechanicApplicationRepository: this.mechanicDisciplinaryRepository,
            emergencyRequestRepository: this.emergencyRequestRepository,
            emergencyPaymentRepository: this.emergencyPaymentRepository,
            bookingRepository: this.bookingRepository,
            paymentRepository: this.paymentRepository,
            ...(this.fileStorageService !== undefined
                ? { fileStorageService: this.fileStorageService }
                : {}),
        });

        return {
            complaint: detail,
            ...(txResult.evaluation
                ? {
                      committedAction: txResult.evaluation.action,
                      committedViolationNumber:
                          txResult.evaluation.violationNumber,
                  }
                : {}),
            mechanicOperationalStatus: txResult.operationalStatus,
        };
    }
}
