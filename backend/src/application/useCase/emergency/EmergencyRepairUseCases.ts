import type { IEmergencyPaymentAllocationRepository } from "../../../domain/repositories/IEmergencyPaymentAllocationRepository.js";
import type { IEmergencyRequestRepository } from "../../../domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyInspectionRepository,
    IEmergencyPaymentRepository,
    IEmergencyRepairRepository,
    IEmergencyServiceReportRepository,
} from "../../../domain/repositories/IEmergencyWorkflowRepositories.js";
import type { IMechanicApplicationRepository } from "../../../domain/repositories/IMechanicApplicationRepository.js";
import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../../../domain/repositories/IVehicleRepository.js";
import type { IWalletRepository } from "../../../domain/repositories/IWalletRepository.js";
import type { IWalletTransactionRepository } from "../../../domain/repositories/IWalletTransactionRepository.js";
import type { EmergencyPaymentAllocation } from "../../../domain/User/entities/EmergencyPaymentAllocation.js";
import type { EmergencyRequest } from "../../../domain/User/entities/EmergencyRequest.js";
import {
    buildUserWalletOwnerKey,
    type Wallet,
} from "../../../domain/User/entities/Wallet.js";
import { WalletTransaction } from "../../../domain/User/entities/WalletTransaction.js";
import {
    EmergencyPayment,
    EmergencyRepair,
    RepairPartUsed,
} from "../../../domain/User/entities/EmergencyWorkflow.js";
import type {
    WalletOwnerRole,
    WalletOwnerType,
    WalletTransactionType,
} from "../../../domain/User/Types/WalletTypes.js";
import type { ITransactionManager } from "../../../infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../../../infrastructure/databases/interface/ITransactionContext.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { ConflictError } from "../../../shared/errors/ConflitError.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../../constants/walletConfig.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type {
    CompleteRepairDto,
    EmergencyServiceReportDto,
    UpdateRepairProgressDto,
} from "../../dtos/emergency/EmergencyWorkflowDtos.js";
import type {
    ICompleteEmergencyRepairUseCase,
    IStartEmergencyRepairUseCase,
    IUpdateEmergencyRepairProgressUseCase,
} from "../../interfaces/emergency/IEmergencyWorkflowUseCases.js";
import type { IMechanicLocationStore } from "../../interfaces/mechanic/IMechanicLocationStore.js";
import type { IMechanicNotificationService } from "../../interfaces/mechanic/IMechanicNotificationService.js";
import { buildEmergencyServiceReport } from "../../services/EmergencyServiceReportBuilder.js";

export class StartEmergencyRepairUseCase
    implements IStartEmergencyRepairUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly inspectionRepository: IEmergencyInspectionRepository,
        private readonly estimateRepository: IEmergencyEstimateRepository,
        private readonly emergencyPaymentRepository: IEmergencyPaymentRepository,
        private readonly repairRepository: IEmergencyRepairRepository,
        private readonly notificationService?: IMechanicNotificationService
    ) {}

    async execute(
        requestId: string,
        mechanicId: string
    ): Promise<EmergencyRepair> {
        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }
        if (request.assignedMechanicId !== mechanicId) {
            throw new ForbiddenError("You are not assigned to this request");
        }
        if (request.status !== "arrived") {
            throw new ConflictError(
                "Repair can only start while mechanic is arrived on site",
                "INVALID_REQUEST_STATUS"
            );
        }

        const [inspection, latestEstimate, payment, existingRepair] =
            await Promise.all([
                this.inspectionRepository.findByEmergencyRequestId(requestId),
                this.estimateRepository.findLatestByEmergencyRequestId(requestId),
                this.emergencyPaymentRepository.findLatestByEmergencyRequestId(
                    requestId
                ),
                this.repairRepository.findByEmergencyRequestId(requestId),
            ]);

        if (!inspection || inspection.status !== "completed") {
            throw new ConflictError("Vehicle inspection must be completed first");
        }

        if (!latestEstimate || !latestEstimate.id) {
            throw new ConflictError("Estimate has not been created yet");
        }

        if (latestEstimate.status !== "paid") {
            throw new ConflictError(
                "Customer payment for the approved estimate is required before starting repair",
                "PAYMENT_REQUIRED_BEFORE_REPAIR"
            );
        }

        if (
            !payment ||
            payment.estimateId !== latestEstimate.id ||
            payment.status !== "paid"
        ) {
            throw new ConflictError(
                "Verified customer payment is required before starting repair",
                "PAYMENT_NOT_VERIFIED"
            );
        }

        const now = new Date();
        let repair: EmergencyRepair;

        if (!existingRepair) {
            repair = await this.repairRepository.create(
                new EmergencyRepair({
                    emergencyRequestId: requestId,
                    mechanicId,
                    estimateId: latestEstimate.id,
                    status: "in_progress",
                    progressLogs: [
                        { note: "Repair work started", loggedAt: now },
                    ],
                    partsUsed: [],
                    startedAt: now,
                })
            );
        } else if (existingRepair.status === "pending") {
            const updated = await this.repairRepository.updateStatusWithGuard(
                requestId,
                mechanicId,
                ["pending"],
                "in_progress",
                { startedAt: now }
            );
            if (!updated) {
                throw new ConflictError("Unable to start repair");
            }
            repair = updated;
        } else if (existingRepair.status === "in_progress") {
            throw new ConflictError(
                "Repair is already in progress",
                "REPAIR_ALREADY_STARTED"
            );
        } else {
            throw new ConflictError(
                "Repair has already been completed",
                "REPAIR_ALREADY_COMPLETED"
            );
        }

        if (this.notificationService) {
            await this.notificationService.notifyCustomerRequestUpdated(request, {
                eventName: "emergency_repair_updated",
                extraPayload: { repair: repair.toObject() },
            });
        }

        return repair;
    }
}

export class UpdateEmergencyRepairProgressUseCase
    implements IUpdateEmergencyRepairProgressUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly repairRepository: IEmergencyRepairRepository,
        private readonly notificationService?: IMechanicNotificationService
    ) {}

    async execute(
        requestId: string,
        mechanicId: string,
        dto: UpdateRepairProgressDto
    ): Promise<EmergencyRepair> {
        if (!dto || typeof dto.note !== "string" || dto.note.trim().length < 2) {
            throw new BadRequest("Progress note must be at least 2 characters");
        }

        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }
        if (request.assignedMechanicId !== mechanicId) {
            throw new ForbiddenError("You are not assigned to this request");
        }

        const updated = await this.repairRepository.appendProgressLog(
            requestId,
            mechanicId,
            {
                note: dto.note.trim(),
                loggedAt: new Date(),
            }
        );

        if (!updated) {
            throw new ConflictError(
                "Repair must be in progress to log updates",
                "REPAIR_NOT_IN_PROGRESS"
            );
        }

        if (this.notificationService) {
            await this.notificationService.notifyCustomerRequestUpdated(request, {
                eventName: "emergency_repair_updated",
                extraPayload: { repair: updated.toObject() },
            });
        }

        return updated;
    }
}

export interface CompleteEmergencyRepairReportDeps {
    userRepository: IUserRepository;
    vehicleRepository: IVehicleRepository;
    mechanicApplicationRepository: IMechanicApplicationRepository;
    inspectionRepository: IEmergencyInspectionRepository;
    estimateRepository: IEmergencyEstimateRepository;
    emergencyPaymentRepository: IEmergencyPaymentRepository;
    serviceReportRepository: IEmergencyServiceReportRepository;
    fileStorageService?: IFileStorageService;
}

export interface CompleteEmergencyRepairWalletDeps {
    emergencyPaymentRepository: IEmergencyPaymentRepository;
    emergencyAllocationRepository: IEmergencyPaymentAllocationRepository;
    walletRepository: IWalletRepository;
    walletTransactionRepository: IWalletTransactionRepository;
}

interface EmergencyReleaseTargetSpec {
    ownerType: WalletOwnerType;
    ownerId?: string;
    ownerRole: WalletOwnerRole;
    ownerKey: string;
    isWithdrawable: boolean;
    amountPaise: number;
    pendingDebitDescription: string;
    availableCreditDescription: string;
    availableCreditType: WalletTransactionType;
}

interface VerifiedEmergencyTargetWallet {
    target: EmergencyReleaseTargetSpec;
    wallet: Wallet;
}

export class CompleteEmergencyRepairUseCase
    implements ICompleteEmergencyRepairUseCase
{
    constructor(
        private readonly emergencyRequestRepository: IEmergencyRequestRepository,
        private readonly repairRepository: IEmergencyRepairRepository,
        private readonly transactionManager: ITransactionManager,
        private readonly locationStore?: IMechanicLocationStore,
        private readonly notificationService?: IMechanicNotificationService,
        private readonly reportDeps?: CompleteEmergencyRepairReportDeps,
        private readonly walletSettlementDeps?: CompleteEmergencyRepairWalletDeps
    ) {
        if (walletSettlementDeps !== undefined) {
            const hasAllDeps = Boolean(
                walletSettlementDeps.emergencyPaymentRepository &&
                    walletSettlementDeps.emergencyAllocationRepository &&
                    walletSettlementDeps.walletRepository &&
                    walletSettlementDeps.walletTransactionRepository
            );
            if (!hasAllDeps) {
                throw new ConflictError(
                    "Emergency repair completion wallet dependencies are partially configured",
                    "INCOMPLETE_EMERGENCY_WALLET_CONFIG"
                );
            }
        }
    }

    async execute(
        requestId: string,
        mechanicId: string,
        dto: CompleteRepairDto
    ): Promise<{
        request: EmergencyRequest;
        repair: EmergencyRepair;
        serviceReport?: EmergencyServiceReportDto;
        serviceReportId?: string;
        reportReference?: string;
    }> {
        if (
            !dto ||
            typeof dto.workPerformed !== "string" ||
            dto.workPerformed.trim().length < 5
        ) {
            throw new BadRequest(
                "Describe the repair work performed (at least 5 characters)",
                "WORK_PERFORMED_REQUIRED"
            );
        }

        const sanitizedParts: RepairPartUsed[] = Array.isArray(dto.partsUsed)
            ? dto.partsUsed.map((part, idx) => {
                  if (
                      !part ||
                      typeof part.name !== "string" ||
                      part.name.trim().length < 2
                  ) {
                      throw new BadRequest(
                          `Part #${idx + 1} requires a valid name`
                      );
                  }
                  const qty = Number(part.quantity ?? 1);
                  if (!Number.isFinite(qty) || qty < 1 || !Number.isInteger(qty)) {
                      throw new BadRequest(
                          `Part #${idx + 1} quantity must be a positive integer`
                      );
                  }
                  return {
                      name: part.name.trim(),
                      quantity: qty,
                      ...(typeof part.notes === "string" && part.notes.trim()
                          ? { notes: part.notes.trim() }
                          : {}),
                  };
              })
            : [];

        const request = await this.emergencyRequestRepository.findById(requestId);
        if (!request) {
            throw new NotfoundError("Emergency request not found");
        }
        if (request.assignedMechanicId !== mechanicId) {
            throw new ForbiddenError("You are not assigned to this request");
        }
        if (request.status === "completed") {
            throw new ConflictError(
                "Emergency request is already completed",
                "REQUEST_ALREADY_COMPLETED"
            );
        }
        if (request.status !== "arrived") {
            throw new ConflictError(
                "Repair can only be completed when mechanic is on-site"
            );
        }

        const now = new Date();
        const result = await this.transactionManager.execute(async (tx) => {
            const completedRepair =
                await this.repairRepository.updateStatusWithGuard(
                    requestId,
                    mechanicId,
                    ["in_progress"],
                    "completed",
                    {
                        workPerformed: dto.workPerformed.trim(),
                        partsUsed: sanitizedParts,
                        completedAt: now,
                    },
                    tx
                );

            if (!completedRepair) {
                throw new ConflictError(
                    "Repair must be started (in_progress) before it can be completed",
                    "REPAIR_NOT_IN_PROGRESS"
                );
            }

            let persistedReportDto: EmergencyServiceReportDto | undefined;
            if (this.reportDeps) {
                const existingReport =
                    await this.reportDeps.serviceReportRepository.findByEmergencyRequestId(
                        requestId,
                        tx
                    );

                if (existingReport) {
                    persistedReportDto = existingReport.toObject();
                } else {
                    const reportEntity = await buildEmergencyServiceReport(
                        {
                            emergencyRequestRepository:
                                this.emergencyRequestRepository,
                            userRepository: this.reportDeps.userRepository,
                            vehicleRepository: this.reportDeps.vehicleRepository,
                            mechanicApplicationRepository:
                                this.reportDeps.mechanicApplicationRepository,
                            inspectionRepository:
                                this.reportDeps.inspectionRepository,
                            estimateRepository:
                                this.reportDeps.estimateRepository,
                            emergencyPaymentRepository:
                                this.reportDeps.emergencyPaymentRepository,
                            fileStorageService:
                                this.reportDeps.fileStorageService,
                        },
                        {
                            request,
                            repair: completedRepair,
                            completedAt: now,
                            transaction: tx,
                        }
                    );

                    const savedReport =
                        await this.reportDeps.serviceReportRepository.create(
                            reportEntity,
                            tx
                        );
                    persistedReportDto = savedReport.toObject();
                }
            }

            if (this.walletSettlementDeps) {
                await this.releaseEmergencyWalletSettlement({
                    request,
                    repair: completedRepair,
                    mechanicId,
                    now,
                    deps: this.walletSettlementDeps,
                    tx,
                });
            }

            const completedRequest =
                await this.emergencyRequestRepository.updateAssignedRequestStatus(
                    requestId,
                    mechanicId,
                    "arrived",
                    "completed",
                    { completedAt: now },
                    tx
                );

            if (!completedRequest) {
                throw new ConflictError(
                    "Unable to complete emergency request in its current state"
                );
            }

            return {
                request: completedRequest,
                repair: completedRepair,
                ...(persistedReportDto
                    ? {
                          serviceReport: persistedReportDto,
                          ...(persistedReportDto.id
                              ? { serviceReportId: persistedReportDto.id }
                              : {}),
                          reportReference: persistedReportDto.reportReference,
                      }
                    : {}),
            };
        });

        if (this.locationStore) {
            await this.locationStore.delete(requestId).catch(() => undefined);
        }

        if (this.notificationService) {
            await this.notificationService.notifyCustomerRequestUpdated(
                result.request,
                {
                    eventName: "emergency_repair_updated",
                    extraPayload: {
                        repair: result.repair.toObject(),
                        ...(result.serviceReportId
                            ? { serviceReportId: result.serviceReportId }
                            : {}),
                        ...(result.reportReference
                            ? { reportReference: result.reportReference }
                            : {}),
                    },
                }
            );
        }

        return result;
    }

    private async releaseEmergencyWalletSettlement(params: {
        request: EmergencyRequest;
        repair: EmergencyRepair;
        mechanicId: string;
        now: Date;
        deps: CompleteEmergencyRepairWalletDeps;
        tx: ITransactionContext;
    }): Promise<void> {
        const { request, repair, mechanicId, now, deps, tx } = params;
        const requestId = request.id!;

        const payment =
            (await deps.emergencyPaymentRepository.findLatestByEstimateId(
                repair.estimateId,
                tx
            )) ??
            (await deps.emergencyPaymentRepository.findLatestByEmergencyRequestId(
                requestId,
                tx
            ));

        if (!payment || !payment.id || payment.status !== "paid") {
            throw new ConflictError(
                "Verified paid emergency payment is required before completing repair",
                "EMERGENCY_PAYMENT_REQUIRED"
            );
        }

        if (
            payment.emergencyRequestId !== requestId ||
            payment.estimateId !== repair.estimateId
        ) {
            throw new ConflictError(
                "Emergency payment does not match repair request or estimate",
                "EMERGENCY_PAYMENT_MISMATCH"
            );
        }

        if (
            payment.mechanicId !== mechanicId ||
            request.assignedMechanicId !== mechanicId
        ) {
            throw new ConflictError(
                "Emergency payment mechanic does not match assigned mechanic",
                "EMERGENCY_MECHANIC_MISMATCH"
            );
        }

        if (
            payment.currency.trim().toUpperCase() !== "INR" ||
            !Number.isSafeInteger(payment.amountPaise) ||
            payment.amountPaise <= 0
        ) {
            throw new BadRequest(
                "Emergency payment currency and paise amount must be valid INR integers",
                "INVALID_EMERGENCY_PAYMENT_SETTLEMENT"
            );
        }

        const allocation =
            await deps.emergencyAllocationRepository.findByEmergencyPaymentId(
                payment.id,
                tx
            );

        this.assertReconciledEmergencyAllocation(
            allocation,
            payment,
            requestId,
            mechanicId
        );

        const allocationId = allocation.id!;
        const targets = this.buildPositiveReleaseTargets(allocation, requestId);

        const verifiedTargets = await this.loadAndVerifyPendingState(
            targets,
            payment,
            allocationId,
            requestId,
            deps,
            tx
        );

        const claimed =
            await deps.emergencyAllocationRepository.updateSettlementStatus(
                {
                    allocationId,
                    expectedStatuses: ["pending_wallet_credited"],
                    settlementStatus: "processing",
                },
                tx
            );

        if (!claimed) {
            throw new ConflictError(
                "Emergency payment allocation could not be claimed for settlement",
                "ALLOCATION_SETTLEMENT_CONFLICT"
            );
        }

        for (const { target, wallet } of verifiedTargets) {
            await this.releaseTargetWalletAndRecordLedger(
                target,
                wallet,
                payment,
                allocationId,
                requestId,
                deps,
                tx
            );
        }

        const settled =
            await deps.emergencyAllocationRepository.updateSettlementStatus(
                {
                    allocationId,
                    expectedStatuses: ["processing"],
                    settlementStatus: "settled",
                    settledAt: now,
                },
                tx
            );

        if (!settled) {
            throw new ConflictError(
                "Failed to finalize emergency payment allocation settlement",
                "ALLOCATION_SETTLEMENT_FINALIZE_FAILED"
            );
        }
    }

    private assertReconciledEmergencyAllocation(
        allocation: EmergencyPaymentAllocation | null,
        payment: EmergencyPayment,
        requestId: string,
        mechanicId: string
    ): asserts allocation is EmergencyPaymentAllocation {
        if (!allocation || !allocation.id) {
            throw new ConflictError(
                "Emergency payment allocation must exist before repair completion",
                "EMERGENCY_ALLOCATION_MISSING"
            );
        }

        if (
            allocation.emergencyPaymentId !== payment.id ||
            allocation.emergencyRequestId !== requestId ||
            allocation.estimateId !== payment.estimateId ||
            allocation.mechanicId !== mechanicId ||
            allocation.currency !== "INR" ||
            allocation.totalAmountPaise !== payment.amountPaise ||
            allocation.mechanicSharePaise +
                allocation.platformSharePaise +
                allocation.adminSharePaise !==
                allocation.totalAmountPaise
        ) {
            throw new ConflictError(
                "Emergency payment allocation integrity check failed",
                "EMERGENCY_ALLOCATION_INTEGRITY_ERROR"
            );
        }

        if (allocation.status === "reversed") {
            throw new ConflictError(
                "Reversed emergency payment allocation cannot be settled",
                "ALLOCATION_REVERSED"
            );
        }

        if (allocation.status !== "allocated") {
            throw new ConflictError(
                "Emergency payment allocation must be in allocated status",
                "ALLOCATION_INVALID_STATE"
            );
        }

        if (allocation.settlementStatus === "settled") {
            throw new ConflictError(
                "Emergency payment allocation has already been settled",
                "ALLOCATION_ALREADY_SETTLED"
            );
        }

        if (allocation.settlementStatus !== "pending_wallet_credited") {
            throw new ConflictError(
                "Stage 1 pending wallet credits must exist before emergency repair completion",
                "PENDING_WALLET_CREDITS_MISSING"
            );
        }
    }

    private buildPositiveReleaseTargets(
        allocation: EmergencyPaymentAllocation,
        requestId: string
    ): EmergencyReleaseTargetSpec[] {
        const allTargets: EmergencyReleaseTargetSpec[] = [
            {
                ownerType: "user",
                ownerId: allocation.mechanicId,
                ownerRole: "mechanic",
                ownerKey: buildUserWalletOwnerKey(allocation.mechanicId),
                isWithdrawable: true,
                amountPaise: allocation.mechanicSharePaise,
                pendingDebitDescription: `Emergency repair mechanic share released from pending balance (Request ${requestId})`,
                availableCreditDescription: `Emergency repair mechanic share (90%) available for withdrawal (Request ${requestId})`,
                availableCreditType: "EMERGENCY_EARNING_RELEASED",
            },
            {
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
                isWithdrawable: false,
                amountPaise: allocation.platformSharePaise,
                pendingDebitDescription: `Emergency repair platform share released from pending balance (Request ${requestId})`,
                availableCreditDescription: `Emergency repair platform revenue (10%) credited to available ledger (Request ${requestId})`,
                availableCreditType: "EMERGENCY_PLATFORM_REVENUE_CREDITED",
            },
            {
                ownerType: "system",
                ownerRole: "admin",
                ownerKey: SYSTEM_ADMIN_POOL_OWNER_KEY,
                isWithdrawable: true,
                amountPaise: allocation.adminSharePaise,
                pendingDebitDescription: `Emergency repair admin commission released from pending balance (Request ${requestId})`,
                availableCreditDescription: `Emergency repair admin commission available (Request ${requestId})`,
                availableCreditType: "EMERGENCY_EARNING_RELEASED",
            },
        ];

        const positiveTargets = allTargets.filter((t) => t.amountPaise > 0);
        if (positiveTargets.length === 0) {
            throw new ConflictError(
                "No positive emergency allocation shares to settle",
                "EMPTY_EMERGENCY_ALLOCATION"
            );
        }
        return positiveTargets;
    }

    private async loadAndVerifyPendingState(
        targets: EmergencyReleaseTargetSpec[],
        payment: EmergencyPayment,
        allocationId: string,
        requestId: string,
        deps: CompleteEmergencyRepairWalletDeps,
        tx: ITransactionContext
    ): Promise<VerifiedEmergencyTargetWallet[]> {
        const verified: VerifiedEmergencyTargetWallet[] = [];

        for (const target of targets) {
            const wallet = await deps.walletRepository.findByOwner(
                target.ownerRole,
                target.ownerKey,
                tx
            );

            if (!wallet || !wallet.id) {
                throw new ConflictError(
                    `Required wallet '${target.ownerKey}' was not found`,
                    "WALLET_NOT_FOUND"
                );
            }

            if (
                wallet.ownerType !== target.ownerType ||
                wallet.ownerRole !== target.ownerRole ||
                wallet.ownerKey !== target.ownerKey ||
                wallet.ownerId !== target.ownerId
            ) {
                throw new ConflictError(
                    `Wallet '${target.ownerKey}' ownership configuration does not match expected owner`,
                    "INVALID_WALLET_OWNER_CONFIG"
                );
            }

            if (wallet.isWithdrawable !== target.isWithdrawable) {
                throw new ConflictError(
                    `Wallet '${target.ownerKey}' withdrawability configuration is invalid`,
                    "INVALID_WALLET_WITHDRAWABLE_CONFIG"
                );
            }

            if (wallet.currency !== "INR") {
                throw new BadRequest(
                    "Wallet currency must be INR for emergency settlement",
                    "UNSUPPORTED_SETTLEMENT_CURRENCY"
                );
            }

            if (wallet.pendingBalancePaise < target.amountPaise) {
                throw new ConflictError(
                    `Insufficient pending balance in wallet '${target.ownerKey}'`,
                    "INSUFFICIENT_PENDING_WALLET_BALANCE"
                );
            }

            const expectedPendingKey = `emergency_pending:${allocationId}:${target.ownerKey}:pending`;
            const pendingEntry =
                await deps.walletTransactionRepository.findByIdempotencyKey(
                    expectedPendingKey,
                    tx
                );

            if (!pendingEntry) {
                throw new ConflictError(
                    `Missing Stage 1 pending ledger entry for '${target.ownerKey}'`,
                    "PENDING_LEDGER_ENTRY_MISSING"
                );
            }

            const hasValidSnapshots =
                Number.isSafeInteger(pendingEntry.previousBalancePaise) &&
                pendingEntry.previousBalancePaise >= 0 &&
                Number.isSafeInteger(pendingEntry.newBalancePaise) &&
                pendingEntry.newBalancePaise >= 0 &&
                pendingEntry.newBalancePaise -
                    pendingEntry.previousBalancePaise ===
                    target.amountPaise;

            const isEntryConsistent =
                pendingEntry.idempotencyKey === expectedPendingKey &&
                pendingEntry.walletId === wallet.id &&
                pendingEntry.ownerType === target.ownerType &&
                pendingEntry.ownerRole === target.ownerRole &&
                pendingEntry.ownerId === target.ownerId &&
                pendingEntry.ownerKey === target.ownerKey &&
                pendingEntry.referenceType === "emergency_payment_allocation" &&
                pendingEntry.referenceId === allocationId &&
                pendingEntry.emergencyRequestId === requestId &&
                pendingEntry.emergencyPaymentId === payment.id &&
                pendingEntry.emergencyAllocationId === allocationId &&
                pendingEntry.type === "EMERGENCY_EARNING_PENDING" &&
                pendingEntry.direction === "credit" &&
                pendingEntry.balanceBucket === "pending" &&
                pendingEntry.status === "posted" &&
                pendingEntry.currency === "INR" &&
                pendingEntry.amountPaise === target.amountPaise &&
                hasValidSnapshots;

            if (!isEntryConsistent) {
                throw new ConflictError(
                    `Stage 1 pending ledger entry for '${target.ownerKey}' is inconsistent`,
                    "PENDING_LEDGER_ENTRY_INCONSISTENT"
                );
            }

            verified.push({ target, wallet });
        }

        return verified;
    }

    private async releaseTargetWalletAndRecordLedger(
        target: EmergencyReleaseTargetSpec,
        wallet: Wallet,
        payment: EmergencyPayment,
        allocationId: string,
        requestId: string,
        deps: CompleteEmergencyRepairWalletDeps,
        tx: ITransactionContext
    ): Promise<void> {
        const release = await deps.walletRepository.releasePendingToAvailable(
            wallet.id!,
            target.amountPaise,
            tx
        );

        if (!release) {
            throw new ConflictError(
                `Insufficient pending balance while releasing wallet '${target.ownerKey}'`,
                "INSUFFICIENT_PENDING_WALLET_BALANCE"
            );
        }

        const pendingDebitKey = `emergency_release:${allocationId}:${target.ownerKey}:pending`;
        const availableCreditKey = `emergency_release:${allocationId}:${target.ownerKey}:available`;

        const baseLedgerFields = {
            walletId: release.wallet.id!,
            ownerType: release.wallet.ownerType,
            ownerRole: release.wallet.ownerRole,
            ownerKey: release.wallet.ownerKey,
            currency: "INR" as const,
            amountPaise: target.amountPaise,
            status: "posted" as const,
            referenceType: "emergency_payment_allocation" as const,
            referenceId: allocationId,
            emergencyRequestId: requestId,
            emergencyPaymentId: payment.id!,
            emergencyAllocationId: allocationId,
            metadata: {
                domain: "emergency",
                recipientRole: release.wallet.ownerRole,
                stage: "emergency_repair_completion",
                emergencyRequestId: requestId,
                emergencyPaymentId: payment.id!,
            },
            ...(release.wallet.ownerId !== undefined
                ? { ownerId: release.wallet.ownerId }
                : {}),
        };

        await deps.walletTransactionRepository.createEntry(
            WalletTransaction.create({
                ...baseLedgerFields,
                type: "EMERGENCY_EARNING_RELEASED",
                direction: "debit",
                balanceBucket: "pending",
                previousBalancePaise: release.pendingBeforePaise,
                newBalancePaise: release.pendingAfterPaise,
                idempotencyKey: pendingDebitKey,
                description: target.pendingDebitDescription,
            }),
            tx
        );

        await deps.walletTransactionRepository.createEntry(
            WalletTransaction.create({
                ...baseLedgerFields,
                type: target.availableCreditType,
                direction: "credit",
                balanceBucket: "available",
                previousBalancePaise: release.availableBeforePaise,
                newBalancePaise: release.availableAfterPaise,
                idempotencyKey: availableCreditKey,
                description: target.availableCreditDescription,
            }),
            tx
        );
    }
}

