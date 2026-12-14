import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import {
    calculateEmergencyPaymentAllocation,
    EMERGENCY_ADMIN_COMMISSION_PERCENT,
    EMERGENCY_MECHANIC_COMMISSION_PERCENT,
    EMERGENCY_PLATFORM_COMMISSION_PERCENT,
} from "../src/application/services/EmergencyPaymentAllocationCalculator.js";
import { EmergencyPaymentAllocation } from "../src/domain/User/entities/EmergencyPaymentAllocation.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import {
    EmergencyEstimate,
    EmergencyPayment,
    EmergencyRepair,
    type EmergencyPaymentProps,
    type EmergencyPaymentStatus,
    type EmergencyEstimateStatus,
    type EmergencyRepairProps,
    type EmergencyRepairStatus,
} from "../src/domain/User/entities/EmergencyWorkflow.js";
import { Wallet, buildUserWalletOwnerKey } from "../src/domain/User/entities/Wallet.js";
import { WalletTransaction } from "../src/domain/User/entities/WalletTransaction.js";
import type {
    WalletOwnerRole,
    WalletReferenceType,
} from "../src/domain/User/Types/WalletTypes.js";
import type {
    IEmergencyPaymentAllocationRepository,
    UpdateEmergencyAllocationSettlementStatusInput,
} from "../src/domain/repositories/IEmergencyPaymentAllocationRepository.js";
import type { IEmergencyRequestRepository } from "../src/domain/repositories/IEmergencyRequestRepository.js";
import type {
    IEmergencyEstimateRepository,
    IEmergencyPaymentRepository,
    IEmergencyRepairRepository,
} from "../src/domain/repositories/IEmergencyWorkflowRepositories.js";
import type {
    FindOrCreateWalletInput,
    IWalletRepository,
} from "../src/domain/repositories/IWalletRepository.js";
import type {
    FindWalletTransactionsCriteria,
    IWalletTransactionRepository,
} from "../src/domain/repositories/IWalletTransactionRepository.js";
import type { IPaymentGateway } from "../src/application/contracts/IPaymentGateway.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import {
    SYSTEM_ADMIN_POOL_OWNER_KEY,
    SYSTEM_PLATFORM_REVENUE_OWNER_KEY,
} from "../src/application/constants/walletConfig.js";
import {
    CreateEmergencyPaymentOrderUseCase,
    EmergencyPaymentSettlementHelper,
    VerifyEmergencyPaymentUseCase,
} from "../src/application/useCase/emergency/EmergencyPaymentUseCases.js";
import { CompleteEmergencyRepairUseCase } from "../src/application/useCase/emergency/EmergencyRepairUseCases.js";
import type { IMechanicLocationStore } from "../src/application/interfaces/mechanic/IMechanicLocationStore.js";
import type { IMechanicNotificationService } from "../src/application/interfaces/mechanic/IMechanicNotificationService.js";
import { HandlePaymentWebhookUseCase } from "../src/application/useCase/booking/HandlePaymentWebhookUseCase.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import type { IBookingRepository } from "../src/domain/repositories/IBookingRepository.js";
import type { IPaymentRepository } from "../src/domain/repositories/IPaymentRepository.js";
import type { PaymentSettlementHelper } from "../src/application/useCase/booking/PaymentSettlementHelper.js";

class InMemoryEmergencyCheckpoint1Store {
    requests = new Map<string, EmergencyRequest>();
    estimates = new Map<string, EmergencyEstimate>();
    payments = new Map<string, EmergencyPayment>();
    repairs = new Map<string, EmergencyRepair>();
    allocations = new Map<string, EmergencyPaymentAllocation>();
    wallets = new Map<string, Wallet>();
    txs: WalletTransaction[] = [];
    seq = 1;

    clone(): InMemoryEmergencyCheckpoint1Store {
        const copy = new InMemoryEmergencyCheckpoint1Store();
        copy.seq = this.seq;
        for (const [k, r] of this.requests.entries()) {
            copy.requests.set(
                k,
                new EmergencyRequest(
                    r.userId,
                    r.vehicleId,
                    { ...r.location },
                    r.emergencyIssueCategory,
                    r.issueTitle,
                    r.issueDescription,
                    [...r.issueImages],
                    r.status,
                    r.assignedMechanicId,
                    [...r.rejectedByMechanicIds],
                    r.id,
                    r.createdAt,
                    r.updatedAt,
                    r.acceptedAt,
                    r.travelStartedAt,
                    r.arrivedAt,
                    r.completedAt,
                    r.cancelledAt,
                    r.cancellationReason
                )
            );
        }
        for (const [k, e] of this.estimates.entries()) {
            copy.estimates.set(k, new EmergencyEstimate(e.toObject()));
        }
        for (const [k, p] of this.payments.entries()) {
            copy.payments.set(k, new EmergencyPayment(p.toObject()));
        }
        for (const [k, rep] of this.repairs.entries()) {
            copy.repairs.set(k, new EmergencyRepair(rep.toObject()));
        }
        for (const [k, a] of this.allocations.entries()) {
            copy.allocations.set(
                k,
                EmergencyPaymentAllocation.create({
                    ...(a.id !== undefined ? { id: a.id } : {}),
                    emergencyPaymentId: a.emergencyPaymentId,
                    emergencyRequestId: a.emergencyRequestId,
                    estimateId: a.estimateId,
                    mechanicId: a.mechanicId,
                    totalAmountPaise: a.totalAmountPaise,
                    mechanicSharePaise: a.mechanicSharePaise,
                    platformSharePaise: a.platformSharePaise,
                    adminSharePaise: a.adminSharePaise,
                    currency: a.currency,
                    status: a.status,
                    settlementStatus: a.settlementStatus,
                    allocatedAt: a.allocatedAt,
                    settledAt: a.settledAt,
                    createdAt: a.createdAt,
                    updatedAt: a.updatedAt,
                })
            );
        }
        for (const [k, w] of this.wallets.entries()) {
            copy.wallets.set(k, Wallet.create(w.toObject()));
        }
        copy.txs = this.txs.map((t) => WalletTransaction.create(t.toObject()));
        return copy;
    }

    restore(snapshot: InMemoryEmergencyCheckpoint1Store) {
        this.requests = snapshot.requests;
        this.estimates = snapshot.estimates;
        this.payments = snapshot.payments;
        this.repairs = snapshot.repairs;
        this.allocations = snapshot.allocations;
        this.wallets = snapshot.wallets;
        this.txs = snapshot.txs;
        this.seq = snapshot.seq;
    }
}

class SerializedTransactionManager implements ITransactionManager {
    private queue: Promise<void> = Promise.resolve();

    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async execute<T>(
        operation: (transaction: ITransactionContext) => Promise<T>
    ): Promise<T> {
        let release!: () => void;
        const prev = this.queue;
        this.queue = new Promise<void>((resolve) => {
            release = resolve;
        });
        await prev;

        const snapshot = this.store.clone();
        try {
            return await operation({} as ITransactionContext);
        } catch (error) {
            this.store.restore(snapshot);
            throw error;
        } finally {
            release();
        }
    }
}

class InMemoryEmergencyRequestRepo implements Partial<IEmergencyRequestRepository> {
    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async findById(requestId: string): Promise<EmergencyRequest | null> {
        return this.store.requests.get(requestId) ?? null;
    }

    async updateAssignedRequestStatus(
        requestId: string,
        mechanicId: string,
        currentStatus: EmergencyRequest["status"],
        newStatus: EmergencyRequest["status"],
        timestamps?: Partial<{
            acceptedAt: Date;
            travelStartedAt: Date;
            arrivedAt: Date;
            completedAt: Date;
        }>
    ): Promise<EmergencyRequest | null> {
        const current = this.store.requests.get(requestId);
        if (
            !current ||
            current.assignedMechanicId !== mechanicId ||
            current.status !== currentStatus
        ) {
            return null;
        }
        const updated = new EmergencyRequest(
            current.userId,
            current.vehicleId,
            { ...current.location },
            current.emergencyIssueCategory,
            current.issueTitle,
            current.issueDescription,
            [...current.issueImages],
            newStatus,
            current.assignedMechanicId,
            [...current.rejectedByMechanicIds],
            current.id,
            current.createdAt,
            new Date(),
            timestamps?.acceptedAt ?? current.acceptedAt,
            timestamps?.travelStartedAt ?? current.travelStartedAt,
            timestamps?.arrivedAt ?? current.arrivedAt,
            timestamps?.completedAt ?? current.completedAt,
            current.cancelledAt,
            current.cancellationReason
        );
        this.store.requests.set(requestId, updated);
        return updated;
    }
}

class InMemoryEmergencyRepairRepo implements IEmergencyRepairRepository {
    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async create(repair: EmergencyRepair): Promise<EmergencyRepair> {
        const id = repair.id ?? `emrep_${this.store.seq++}`;
        const saved = new EmergencyRepair({ ...repair.toObject(), id });
        this.store.repairs.set(repair.emergencyRequestId, saved);
        return saved;
    }

    async findByEmergencyRequestId(emergencyRequestId: string) {
        return this.store.repairs.get(emergencyRequestId) ?? null;
    }

    async appendProgressLog() {
        return null;
    }

    async updateStatusWithGuard(
        emergencyRequestId: string,
        mechanicId: string,
        expectedStatuses: EmergencyRepairStatus[],
        nextStatus: EmergencyRepairStatus,
        updates?: Partial<EmergencyRepairProps>
    ): Promise<EmergencyRepair | null> {
        const current = this.store.repairs.get(emergencyRequestId);
        if (
            !current ||
            current.mechanicId !== mechanicId ||
            !expectedStatuses.includes(current.status)
        ) {
            return null;
        }
        const updated = new EmergencyRepair({
            ...current.toObject(),
            ...updates,
            status: nextStatus,
        });
        this.store.repairs.set(emergencyRequestId, updated);
        return updated;
    }
}

class InMemoryEmergencyEstimateRepo implements IEmergencyEstimateRepository {
    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async create(estimate: EmergencyEstimate): Promise<EmergencyEstimate> {
        const id = estimate.id ?? `est_${this.store.seq++}`;
        const saved = new EmergencyEstimate({ ...estimate.toObject(), id });
        this.store.estimates.set(id, saved);
        return saved;
    }

    async findById(estimateId: string): Promise<EmergencyEstimate | null> {
        return this.store.estimates.get(estimateId) ?? null;
    }

    async findAllByEmergencyRequestId(emergencyRequestId: string) {
        return [...this.store.estimates.values()].filter(
            (e) => e.emergencyRequestId === emergencyRequestId
        );
    }

    async findLatestByEmergencyRequestId(emergencyRequestId: string) {
        const list = await this.findAllByEmergencyRequestId(emergencyRequestId);
        return list.sort((a, b) => b.revision - a.revision)[0] ?? null;
    }

    async updateStatusWithGuard(
        estimateId: string,
        expectedStatuses: EmergencyEstimateStatus[],
        nextStatus: EmergencyEstimateStatus,
        updates?: Partial<ReturnType<EmergencyEstimate["toObject"]>>
    ): Promise<EmergencyEstimate | null> {
        const current = this.store.estimates.get(estimateId);
        if (!current || !expectedStatuses.includes(current.status)) {
            return null;
        }
        const updated = new EmergencyEstimate({
            ...current.toObject(),
            ...updates,
            status: nextStatus,
        });
        this.store.estimates.set(estimateId, updated);
        return updated;
    }

    async markRejectedRevisionsSuperseded(): Promise<number> {
        return 0;
    }
}

class InMemoryEmergencyPaymentRepo implements IEmergencyPaymentRepository {
    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async create(payment: EmergencyPayment): Promise<EmergencyPayment> {
        const id = payment.id ?? `epay_${this.store.seq++}`;
        const saved = new EmergencyPayment({ ...payment.toObject(), id });
        this.store.payments.set(id, saved);
        return saved;
    }

    async findById(paymentId: string): Promise<EmergencyPayment | null> {
        return this.store.payments.get(paymentId) ?? null;
    }

    async findLatestByEmergencyRequestId(emergencyRequestId: string) {
        return (
            [...this.store.payments.values()]
                .filter((p) => p.emergencyRequestId === emergencyRequestId)
                .at(-1) ?? null
        );
    }

    async findLatestByEstimateId(estimateId: string) {
        return (
            [...this.store.payments.values()]
                .filter((p) => p.estimateId === estimateId)
                .at(-1) ?? null
        );
    }

    async findByRazorpayOrderId(orderId: string) {
        return (
            [...this.store.payments.values()].find(
                (p) => p.razorpayOrderId === orderId
            ) ?? null
        );
    }

    async findByRazorpayPaymentId(razorpayPaymentId: string) {
        return (
            [...this.store.payments.values()].find(
                (p) => p.razorpayPaymentId === razorpayPaymentId
            ) ?? null
        );
    }

    async updateStatusWithGuard(
        paymentId: string,
        expectedStatuses: EmergencyPaymentStatus[],
        nextStatus: EmergencyPaymentStatus,
        updates?: Partial<EmergencyPaymentProps>
    ): Promise<EmergencyPayment | null> {
        const current = this.store.payments.get(paymentId);
        if (!current || !expectedStatuses.includes(current.status)) {
            return null;
        }
        const updated = new EmergencyPayment({
            ...current.toObject(),
            ...updates,
            status: nextStatus,
        });
        this.store.payments.set(paymentId, updated);
        return updated;
    }
}

class InMemoryEmergencyAllocationRepo
    implements IEmergencyPaymentAllocationRepository
{
    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async create(
        allocation: EmergencyPaymentAllocation
    ): Promise<EmergencyPaymentAllocation> {
        for (const existing of this.store.allocations.values()) {
            if (existing.emergencyPaymentId === allocation.emergencyPaymentId) {
                throw new ConflictError(
                    "Emergency payment allocation already exists",
                    "DUPLICATE_EMERGENCY_ALLOCATION"
                );
            }
        }
        const id = allocation.id ?? `ealloc_${this.store.seq++}`;
        const saved = EmergencyPaymentAllocation.create({
            id,
            emergencyPaymentId: allocation.emergencyPaymentId,
            emergencyRequestId: allocation.emergencyRequestId,
            estimateId: allocation.estimateId,
            mechanicId: allocation.mechanicId,
            totalAmountPaise: allocation.totalAmountPaise,
            mechanicSharePaise: allocation.mechanicSharePaise,
            platformSharePaise: allocation.platformSharePaise,
            adminSharePaise: allocation.adminSharePaise,
            currency: allocation.currency,
            status: allocation.status,
            settlementStatus: allocation.settlementStatus,
            allocatedAt: allocation.allocatedAt,
            settledAt: allocation.settledAt,
        });
        this.store.allocations.set(id, saved);
        return saved;
    }

    async findById(allocationId: string) {
        return this.store.allocations.get(allocationId) ?? null;
    }

    async findByEmergencyPaymentId(emergencyPaymentId: string) {
        return (
            [...this.store.allocations.values()].find(
                (a) => a.emergencyPaymentId === emergencyPaymentId
            ) ?? null
        );
    }

    async findByEmergencyRequestId(emergencyRequestId: string) {
        return (
            [...this.store.allocations.values()]
                .filter((a) => a.emergencyRequestId === emergencyRequestId)
                .at(-1) ?? null
        );
    }

    async updateSettlementStatus(
        input: UpdateEmergencyAllocationSettlementStatusInput
    ): Promise<EmergencyPaymentAllocation | null> {
        const current = this.store.allocations.get(input.allocationId);
        if (
            !current ||
            !input.expectedStatuses.includes(current.settlementStatus)
        ) {
            return null;
        }
        const updated = EmergencyPaymentAllocation.create({
            id: current.id!,
            emergencyPaymentId: current.emergencyPaymentId,
            emergencyRequestId: current.emergencyRequestId,
            estimateId: current.estimateId,
            mechanicId: current.mechanicId,
            totalAmountPaise: current.totalAmountPaise,
            mechanicSharePaise: current.mechanicSharePaise,
            platformSharePaise: current.platformSharePaise,
            adminSharePaise: current.adminSharePaise,
            currency: current.currency,
            status: current.status,
            settlementStatus: input.settlementStatus,
            allocatedAt: current.allocatedAt,
            settledAt: input.settledAt ?? current.settledAt,
        });
        this.store.allocations.set(updated.id!, updated);
        return updated;
    }
}

class InMemoryWalletRepo implements IWalletRepository {
    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async findOrCreateWallet(input: FindOrCreateWalletInput): Promise<Wallet> {
        for (const w of this.store.wallets.values()) {
            if (w.ownerRole === input.ownerRole && w.ownerKey === input.ownerKey) {
                return Wallet.create(w.toObject());
            }
        }
        const id = `wallet_${this.store.seq++}`;
        const wallet = Wallet.create({
            id,
            ownerType: input.ownerType,
            ownerRole: input.ownerRole,
            ownerKey: input.ownerKey,
            currency: "INR",
            isWithdrawable: input.isWithdrawable,
            pendingBalancePaise: 0,
            availableBalancePaise: 0,
            reservedBalancePaise: 0,
            totalWithdrawnPaise: 0,
            totalEarningsPaise: 0,
            ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
        });
        this.store.wallets.set(id, wallet);
        return Wallet.create(wallet.toObject());
    }

    async findById(walletId: string): Promise<Wallet | null> {
        const w = this.store.wallets.get(walletId);
        return w ? Wallet.create(w.toObject()) : null;
    }

    async findByOwner(
        ownerRole: WalletOwnerRole,
        ownerKey: string
    ): Promise<Wallet | null> {
        for (const w of this.store.wallets.values()) {
            if (w.ownerRole === ownerRole && w.ownerKey === ownerKey) {
                return Wallet.create(w.toObject());
            }
        }
        return null;
    }

    async creditPendingBalance(walletId: string, amountPaise: number) {
        const current = this.store.wallets.get(walletId);
        if (!current) {
            throw new ConflictError("Wallet not found");
        }
        const previousBalancePaise = current.pendingBalancePaise;
        const newBalancePaise = previousBalancePaise + amountPaise;
        const updated = Wallet.create({
            ...current.toObject(),
            pendingBalancePaise: newBalancePaise,
            totalEarningsPaise: current.totalEarningsPaise + amountPaise,
        });
        this.store.wallets.set(walletId, updated);
        return { wallet: updated, previousBalancePaise, newBalancePaise };
    }

    async releasePendingToAvailable(walletId: string, amountPaise: number) {
        const current = this.store.wallets.get(walletId);
        if (!current || current.pendingBalancePaise < amountPaise) {
            return null;
        }
        const pendingBeforePaise = current.pendingBalancePaise;
        const pendingAfterPaise = pendingBeforePaise - amountPaise;
        const availableBeforePaise = current.availableBalancePaise;
        const availableAfterPaise = availableBeforePaise + amountPaise;
        const updated = Wallet.create({
            ...current.toObject(),
            pendingBalancePaise: pendingAfterPaise,
            availableBalancePaise: availableAfterPaise,
        });
        this.store.wallets.set(walletId, updated);
        return {
            wallet: updated,
            pendingBeforePaise,
            pendingAfterPaise,
            availableBeforePaise,
            availableAfterPaise,
        };
    }

    async creditAvailableBalance(walletId: string, amountPaise: number) {
        const current = this.store.wallets.get(walletId);
        if (!current) {
            throw new ConflictError("Wallet not found");
        }
        return {
            wallet: current,
            previousBalancePaise: current.availableBalancePaise,
            newBalancePaise: current.availableBalancePaise + amountPaise,
        };
    }

    async reserveAvailableBalance() {
        return null;
    }

    async releaseReservedToAvailable() {
        return null;
    }

    async markReservedAsWithdrawn() {
        return null;
    }
}

class InMemoryWalletTxRepo implements IWalletTransactionRepository {
    failOnEntryCount: number | null = null;

    constructor(private readonly store: InMemoryEmergencyCheckpoint1Store) {}

    async createEntry(entry: WalletTransaction): Promise<WalletTransaction> {
        if (
            this.failOnEntryCount !== null &&
            this.store.txs.length + 1 === this.failOnEntryCount
        ) {
            throw new ConflictError(
                "Simulated ledger failure",
                "SIMULATED_LEDGER_WRITE_ERROR"
            );
        }
        const existing = await this.findByIdempotencyKey(entry.idempotencyKey);
        if (existing) {
            throw new ConflictError(
                "Duplicate wallet transaction idempotency key",
                "DUPLICATE_WALLET_TRANSACTION"
            );
        }
        const saved = WalletTransaction.create({
            ...entry.toObject(),
            id: entry.id ?? `wtx_${this.store.seq++}`,
        });
        this.store.txs.push(saved);
        return saved;
    }

    async findByIdempotencyKey(
        idempotencyKey: string
    ): Promise<WalletTransaction | null> {
        return (
            this.store.txs.find((t) => t.idempotencyKey === idempotencyKey) ??
            null
        );
    }

    async findByWalletId(criteria: FindWalletTransactionsCriteria) {
        const items = this.store.txs.filter(
            (t) => t.walletId === criteria.walletId
        );
        return { items, total: items.length };
    }

    async findByReference(
        referenceType: WalletReferenceType,
        referenceId: string
    ) {
        return this.store.txs.filter(
            (t) =>
                t.referenceType === referenceType &&
                t.referenceId === referenceId
        );
    }

    async summarizeByWalletId() {
        return { pendingNetPaise: 0, availableNetPaise: 0, reservedNetPaise: 0 };
    }
}

class StubPaymentGateway implements IPaymentGateway {
    constructor(
        private readonly options?: {
            captureStatus?: string;
            amountPaise?: number;
            currency?: string;
            signatureValid?: boolean;
            webhookValid?: boolean;
        }
    ) {}

    getKeyId() {
        return "rzp_test_emergency_cp1";
    }

    async createOrder() {
        return {
            orderId: "order_cp1_1",
            amount: 48300,
            currency: "INR",
            receipt: "rcpt_cp1",
            status: "created",
        };
    }

    verifyPaymentSignature(): boolean {
        return this.options?.signatureValid ?? true;
    }

    verifyWebhookSignature(): boolean {
        return this.options?.webhookValid ?? true;
    }

    async fetchPayment(paymentId: string) {
        const status = this.options?.captureStatus ?? "captured";
        return {
            paymentId,
            orderId: "order_cp1_1",
            status,
            amount: this.options?.amountPaise ?? 48300,
            currency: this.options?.currency ?? "INR",
            captured: status === "captured",
        };
    }

    async refundPayment(input: { paymentId: string; amountPaise?: number }) {
        return {
            refundId: "rfnd_stub",
            paymentId: input.paymentId,
            amount: input.amountPaise ?? 0,
            status: "processed",
        };
    }
}

function createFixture(options?: {
    amount?: number;
    currency?: string;
    paymentMechanicId?: string;
    assignedMechanicId?: string | null;
    gatewayOptions?: ConstructorParameters<typeof StubPaymentGateway>[0];
}) {
    const store = new InMemoryEmergencyCheckpoint1Store();
    const amountInr = options?.amount ?? 483;
    const amountPaise = Math.round(amountInr * 100);
    const assignedMechanicId =
        options?.assignedMechanicId !== undefined
            ? options.assignedMechanicId
            : "mech_1";
    const paymentMechanicId = options?.paymentMechanicId ?? "mech_1";

    const req = new EmergencyRequest(
        "cust_1",
        "veh_1",
        { latitude: 10.0, longitude: 76.0 },
        "battery",
        "Battery dead",
        undefined,
        [],
        "arrived",
        assignedMechanicId,
        [],
        "emreq_1"
    );
    store.requests.set("emreq_1", req);

    const est = new EmergencyEstimate({
        id: "emest_1",
        emergencyRequestId: "emreq_1",
        mechanicId: paymentMechanicId,
        customerId: "cust_1",
        inspectionId: "eminsp_1",
        revision: 1,
        inspectionCharge: 200,
        items: [
            {
                category: "labour",
                description: "Emergency battery jumpstart & terminal repair",
                quantity: 1,
                unitPrice: amountInr - 200,
                totalPrice: amountInr - 200,
            },
        ],
        partsTotal: 0,
        labourTotal: amountInr - 200,
        additionalTotal: 0,
        totalAmount: amountInr,
        status: "approved",
    });
    store.estimates.set("emest_1", est);

    const pay = new EmergencyPayment({
        id: "empay_1",
        emergencyRequestId: "emreq_1",
        estimateId: "emest_1",
        estimateRevision: 1,
        customerId: "cust_1",
        mechanicId: paymentMechanicId,
        amount: amountInr,
        amountPaise,
        currency: options?.currency ?? "INR",
        razorpayOrderId: "order_cp1_1",
        status: "pending",
        idempotencyKey: "idem_em_1",
    });
    store.payments.set("empay_1", pay);
    store.repairs.set(
        "emreq_1",
        new EmergencyRepair({
            id: "emrep_1",
            emergencyRequestId: "emreq_1",
            mechanicId: paymentMechanicId,
            estimateId: "emest_1",
            status: "in_progress",
            progressLogs: [],
            partsUsed: [],
            startedAt: new Date(),
        })
    );

    const requestRepo = new InMemoryEmergencyRequestRepo(
        store
    ) as unknown as IEmergencyRequestRepository;
    const estimateRepo = new InMemoryEmergencyEstimateRepo(store);
    const paymentRepo = new InMemoryEmergencyPaymentRepo(store);
    const repairRepo = new InMemoryEmergencyRepairRepo(store);
    const allocationRepo = new InMemoryEmergencyAllocationRepo(store);
    const walletRepo = new InMemoryWalletRepo(store);
    const walletTxRepo = new InMemoryWalletTxRepo(store);
    const txManager = new SerializedTransactionManager(store);
    const locationStore = {
        deletedIds: [] as string[],
        async save() {},
        async get() { return null; },
        async delete(requestId: string) {
            this.deletedIds.push(requestId);
        },
    };
    const notifications: Array<{ requestId: string; eventName: string }> = [];
    const notificationService = {
        async notifyCustomerRequestUpdated(
            request: EmergencyRequest,
            payload?: { eventName?: string }
        ) {
            notifications.push({
                requestId: request.id!,
                eventName: payload?.eventName ?? "unknown",
            });
        },
        async notifyMechanicRequestUpdated() {},
        async notifyNearbyMechanics() {},
    } as unknown as IMechanicNotificationService;

    const gateway = new StubPaymentGateway({
        amountPaise,
        currency: options?.currency ?? "INR",
        ...options?.gatewayOptions,
    });

    const settlementHelper = new EmergencyPaymentSettlementHelper(
        requestRepo,
        estimateRepo,
        paymentRepo,
        txManager,
        undefined,
        allocationRepo,
        walletRepo,
        walletTxRepo
    );
    const createOrderUseCase = new CreateEmergencyPaymentOrderUseCase(
        requestRepo,
        estimateRepo,
        paymentRepo,
        gateway
    );
    const verifyUseCase = new VerifyEmergencyPaymentUseCase(
        requestRepo,
        paymentRepo,
        gateway,
        settlementHelper
    );
    const completeRepairUseCase = new CompleteEmergencyRepairUseCase(
        requestRepo,
        repairRepo,
        txManager,
        locationStore as unknown as IMechanicLocationStore,
        notificationService,
        undefined,
        {
            emergencyPaymentRepository: paymentRepo,
            emergencyAllocationRepository: allocationRepo,
            walletRepository: walletRepo,
            walletTransactionRepository: walletTxRepo,
        }
    );
    const webhookUseCase = new HandlePaymentWebhookUseCase(
        {} as IBookingRepository,
        {
            findByRazorpayOrderId: async () => null,
            findByRazorpayPaymentId: async () => null,
        } as unknown as IPaymentRepository,
        gateway,
        {} as PaymentSettlementHelper,
        paymentRepo,
        settlementHelper
    );

    return {
        store,
        requestRepo,
        estimateRepo,
        paymentRepo,
        repairRepo,
        allocationRepo,
        walletRepo,
        walletTxRepo,
        locationStore,
        notifications,
        settlementHelper,
        createOrderUseCase,
        verifyUseCase,
        completeRepairUseCase,
        webhookUseCase,
    };
}

function buildWebhookPayload(
    event: "payment.captured" | "order.paid",
    orderId = "order_cp1_1",
    paymentId = "pay_rzp_1",
    amount = 48300,
    currency = "INR"
) {
    const payload = {
        event,
        payload: {
            payment: {
                entity: {
                    id: paymentId,
                    order_id: orderId,
                    status: "captured",
                    amount,
                    currency,
                },
            },
        },
    };
    const rawBody = Buffer.from(JSON.stringify(payload), "utf8");
    const signature = crypto
        .createHmac("sha256", "unused_stub_secret")
        .update(rawBody)
        .digest("hex");
    return { rawBody, signature, payload };
}

test("Emergency calculator enforces 90% Mechanic / 10% Platform / 0% Admin in integer paise", () => {
    assert.equal(EMERGENCY_MECHANIC_COMMISSION_PERCENT, 90);
    assert.equal(EMERGENCY_PLATFORM_COMMISSION_PERCENT, 10);
    assert.equal(EMERGENCY_ADMIN_COMMISSION_PERCENT, 0);

    const case483 = calculateEmergencyPaymentAllocation({
        totalAmountPaise: 48300,
        currency: "INR",
    });
    assert.deepEqual(case483, {
        totalAmountPaise: 48300,
        mechanicSharePaise: 43470,
        platformSharePaise: 4830,
        adminSharePaise: 0,
        currency: "INR",
    });

    const odd105 = calculateEmergencyPaymentAllocation({
        totalAmountPaise: 105,
        currency: "inr",
    });
    assert.equal(odd105.platformSharePaise, 10);
    assert.equal(odd105.mechanicSharePaise, 95);
    assert.equal(odd105.adminSharePaise, 0);
    assert.equal(
        odd105.mechanicSharePaise +
            odd105.platformSharePaise +
            odd105.adminSharePaise,
        105
    );

    const odd1 = calculateEmergencyPaymentAllocation({
        totalAmountPaise: 1,
        currency: "INR",
    });
    assert.equal(odd1.platformSharePaise, 0);
    assert.equal(odd1.mechanicSharePaise, 1);

    assert.throws(() =>
        calculateEmergencyPaymentAllocation({ totalAmountPaise: 0 })
    );
    assert.throws(() =>
        calculateEmergencyPaymentAllocation({ totalAmountPaise: -100 })
    );
    assert.throws(() =>
        calculateEmergencyPaymentAllocation({ totalAmountPaise: 100.5 })
    );
    assert.throws(() =>
        calculateEmergencyPaymentAllocation({
            totalAmountPaise: 48300,
            currency: "USD",
        })
    );
});

test("EmergencyPaymentAllocation entity rejects invalid invariants or non-zero admin share", () => {
    assert.throws(() =>
        EmergencyPaymentAllocation.create({
            emergencyPaymentId: "ep_1",
            emergencyRequestId: "er_1",
            estimateId: "ee_1",
            mechanicId: "m_1",
            totalAmountPaise: 10000,
            mechanicSharePaise: 8500,
            platformSharePaise: 1000,
            adminSharePaise: 500,
            currency: "INR",
            status: "allocated",
            settlementStatus: "pending",
        })
    );

    assert.throws(() =>
        EmergencyPaymentAllocation.create({
            emergencyPaymentId: "ep_1",
            emergencyRequestId: "er_1",
            estimateId: "ee_1",
            mechanicId: "m_1",
            totalAmountPaise: 10000,
            mechanicSharePaise: 8999,
            platformSharePaise: 1000,
            adminSharePaise: 0,
            currency: "INR",
            status: "allocated",
            settlementStatus: "pending",
        })
    );
});

test("VerifyEmergencyPaymentUseCase settles ₹483 payment -> creates allocation + credits Mechanic & Platform pending wallets only (Admin untouched)", async () => {
    const fixture = createFixture({ amount: 483 });

    const res = await fixture.verifyUseCase.execute("emreq_1", "cust_1", {
        razorpayOrderId: "order_cp1_1",
        razorpayPaymentId: "pay_rzp_483",
        razorpaySignature: "sig_ok",
    });

    assert.equal(res.paymentStatus, "paid");
    assert.equal(res.estimateStatus, "paid");

    const allocation =
        await fixture.allocationRepo.findByEmergencyPaymentId("empay_1");
    assert.ok(allocation);
    assert.equal(allocation.totalAmountPaise, 48300);
    assert.equal(allocation.mechanicSharePaise, 43470);
    assert.equal(allocation.platformSharePaise, 4830);
    assert.equal(allocation.adminSharePaise, 0);
    assert.equal(allocation.status, "allocated");
    assert.equal(allocation.settlementStatus, "pending_wallet_credited");

    const mechanicWallet = await fixture.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    assert.ok(mechanicWallet);
    assert.equal(mechanicWallet.isWithdrawable, true);
    assert.equal(mechanicWallet.pendingBalancePaise, 43470);
    assert.equal(mechanicWallet.availableBalancePaise, 0);

    const platformWallet = await fixture.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    assert.ok(platformWallet);
    assert.equal(platformWallet.isWithdrawable, false);
    assert.equal(platformWallet.pendingBalancePaise, 4830);
    assert.equal(platformWallet.availableBalancePaise, 0);

    const adminWallet = await fixture.walletRepo.findByOwner(
        "admin",
        SYSTEM_ADMIN_POOL_OWNER_KEY
    );
    assert.equal(adminWallet, null);
    assert.equal(fixture.store.wallets.size, 2);

    assert.equal(fixture.store.txs.length, 2);
    for (const tx of fixture.store.txs) {
        assert.equal(tx.type, "EMERGENCY_EARNING_PENDING");
        assert.equal(tx.direction, "credit");
        assert.equal(tx.balanceBucket, "pending");
        assert.equal(tx.referenceType, "emergency_payment_allocation");
        assert.equal(tx.referenceId, allocation.id);
        assert.equal(tx.emergencyRequestId, "emreq_1");
        assert.equal(tx.emergencyPaymentId, "empay_1");
        assert.equal(tx.emergencyAllocationId, allocation.id);
        assert.equal(
            tx.idempotencyKey,
            `emergency_pending:${allocation.id}:${tx.ownerKey}:pending`
        );
    }
});

test("Webhook payment.captured settles emergency payment and credits pending wallets idempotently", async () => {
    const fixture = createFixture({ amount: 483 });
    const webhook = buildWebhookPayload("payment.captured");

    const first = await fixture.webhookUseCase.execute(
        webhook.rawBody,
        webhook.signature,
        webhook.payload
    );
    assert.equal(first.processed, true);

    const second = await fixture.webhookUseCase.execute(
        webhook.rawBody,
        webhook.signature,
        webhook.payload
    );
    assert.equal(second.processed, true);

    assert.equal(fixture.store.allocations.size, 1);
    assert.equal(fixture.store.txs.length, 2);

    const mechanicWallet = await fixture.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    const platformWallet = await fixture.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    assert.equal(mechanicWallet?.pendingBalancePaise, 43470);
    assert.equal(platformWallet?.pendingBalancePaise, 4830);
    assert.equal(
        await fixture.walletRepo.findByOwner("admin", SYSTEM_ADMIN_POOL_OWNER_KEY),
        null
    );
});

test("Concurrent Verify + Webhook invocations produce exact single allocation and single pending credit per recipient", async () => {
    const fixture = createFixture({ amount: 483 });
    const webhook = buildWebhookPayload("order.paid");

    await Promise.all([
        fixture.verifyUseCase.execute("emreq_1", "cust_1", {
            razorpayOrderId: "order_cp1_1",
            razorpayPaymentId: "pay_rzp_483",
            razorpaySignature: "sig_ok",
        }),
        fixture.webhookUseCase.execute(
            webhook.rawBody,
            webhook.signature,
            webhook.payload
        ),
    ]);

    assert.equal(fixture.store.allocations.size, 1);
    assert.equal(fixture.store.txs.length, 2);

    const mechanicWallet = await fixture.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    const platformWallet = await fixture.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    assert.equal(mechanicWallet?.pendingBalancePaise, 43470);
    assert.equal(platformWallet?.pendingBalancePaise, 4830);
});

test("Retry recovery: already-paid emergency with pending allocation finishes missing platform credit without double-crediting mechanic", async () => {
    const fixture = createFixture({ amount: 483 });

    const paidPayment = new EmergencyPayment({
        ...fixture.store.payments.get("empay_1")!.toObject(),
        status: "paid",
        razorpayPaymentId: "pay_rzp_recover",
        paidAt: new Date(),
    });
    fixture.store.payments.set("empay_1", paidPayment);
    fixture.store.estimates.set(
        "emest_1",
        new EmergencyEstimate({
            ...fixture.store.estimates.get("emest_1")!.toObject(),
            status: "paid",
            paidAt: new Date(),
        })
    );

    const alloc = await fixture.allocationRepo.create(
        EmergencyPaymentAllocation.create({
            id: "ealloc_recover",
            emergencyPaymentId: "empay_1",
            emergencyRequestId: "emreq_1",
            estimateId: "emest_1",
            mechanicId: "mech_1",
            totalAmountPaise: 48300,
            mechanicSharePaise: 43470,
            platformSharePaise: 4830,
            adminSharePaise: 0,
            currency: "INR",
            status: "allocated",
            settlementStatus: "pending",
        })
    );
    const mechWallet = await fixture.walletRepo.findOrCreateWallet({
        ownerType: "user",
        ownerId: "mech_1",
        ownerRole: "mechanic",
        ownerKey: buildUserWalletOwnerKey("mech_1"),
        isWithdrawable: true,
    });
    await fixture.walletRepo.creditPendingBalance(mechWallet.id!, 43470);
    await fixture.walletTxRepo.createEntry(
        WalletTransaction.create({
            walletId: mechWallet.id!,
            ownerType: "user",
            ownerId: "mech_1",
            ownerRole: "mechanic",
            ownerKey: buildUserWalletOwnerKey("mech_1"),
            type: "EMERGENCY_EARNING_PENDING",
            direction: "credit",
            balanceBucket: "pending",
            amountPaise: 43470,
            currency: "INR",
            previousBalancePaise: 0,
            newBalancePaise: 43470,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: alloc.id!,
            emergencyRequestId: "emreq_1",
            emergencyPaymentId: "empay_1",
            emergencyAllocationId: alloc.id!,
            idempotencyKey: `emergency_pending:${alloc.id!}:${buildUserWalletOwnerKey("mech_1")}:pending`,
            description: "Recovered pre-existing mechanic credit",
        })
    );

    await fixture.verifyUseCase.execute("emreq_1", "cust_1", {
        razorpayOrderId: "order_cp1_1",
        razorpayPaymentId: "pay_rzp_recover",
        razorpaySignature: "sig_ok",
    });

    const refreshedMechWallet = await fixture.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    const refreshedPlatformWallet = await fixture.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    const refreshedAlloc =
        await fixture.allocationRepo.findByEmergencyPaymentId("empay_1");

    assert.equal(refreshedMechWallet?.pendingBalancePaise, 43470);
    assert.equal(refreshedPlatformWallet?.pendingBalancePaise, 4830);
    assert.equal(refreshedAlloc?.settlementStatus, "pending_wallet_credited");
    assert.equal(fixture.store.txs.length, 2);
});

test("Failed payment or ledger write failure leaves 0 allocations, 0 wallet credits, 0 ledger entries (atomic rollback)", async () => {
    const failedSigFixture = createFixture({
        amount: 483,
        gatewayOptions: { signatureValid: false },
    });
    await assert.rejects(() =>
        failedSigFixture.verifyUseCase.execute("emreq_1", "cust_1", {
            razorpayOrderId: "order_cp1_1",
            razorpayPaymentId: "pay_bad",
            razorpaySignature: "sig_bad",
        })
    );
    assert.equal(failedSigFixture.store.allocations.size, 0);
    assert.equal(failedSigFixture.store.wallets.size, 0);
    assert.equal(failedSigFixture.store.txs.length, 0);

    const rollbackFixture = createFixture({ amount: 483 });
    rollbackFixture.walletTxRepo.failOnEntryCount = 2;

    await assert.rejects(() =>
        rollbackFixture.verifyUseCase.execute("emreq_1", "cust_1", {
            razorpayOrderId: "order_cp1_1",
            razorpayPaymentId: "pay_rollback",
            razorpaySignature: "sig_ok",
        })
    );
    assert.equal(rollbackFixture.store.payments.get("empay_1")?.status, "pending");
    assert.equal(rollbackFixture.store.estimates.get("emest_1")?.status, "approved");
    assert.equal(rollbackFixture.store.allocations.size, 0);
    assert.equal(rollbackFixture.store.wallets.size, 0);
    assert.equal(rollbackFixture.store.txs.length, 0);
});

test("Mismatch between payment mechanic and assigned mechanic rejects cleanly with full rollback", async () => {
    const fixture = createFixture({
        amount: 483,
        paymentMechanicId: "mech_1",
        assignedMechanicId: "mech_other",
    });

    await assert.rejects(
        () =>
            fixture.verifyUseCase.execute("emreq_1", "cust_1", {
                razorpayOrderId: "order_cp1_1",
                razorpayPaymentId: "pay_mismatch",
                razorpaySignature: "sig_ok",
            }),
        (err: unknown) =>
            err instanceof ConflictError &&
            err.code === "EMERGENCY_MECHANIC_MISMATCH"
    );

    assert.equal(fixture.store.payments.get("empay_1")?.status, "pending");
    assert.equal(fixture.store.allocations.size, 0);
    assert.equal(fixture.store.wallets.size, 0);
});

test("CompleteEmergencyRepairUseCase atomically releases pending mechanic (90%) and platform (10%) balances to available, leaves Admin untouched, and rejects duplicates/concurrency", async () => {
    const fixture = createFixture({ amount: 1250 });

    await fixture.verifyUseCase.execute("emreq_1", "cust_1", {
        razorpayOrderId: "order_cp1_1",
        razorpayPaymentId: "pay_em_stage2",
        razorpaySignature: "sig_ok",
    });

    const mechPendingBefore = await fixture.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    const platformPendingBefore = await fixture.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    assert.equal(mechPendingBefore?.pendingBalancePaise, 112500);
    assert.equal(mechPendingBefore?.availableBalancePaise, 0);
    assert.equal(platformPendingBefore?.pendingBalancePaise, 12500);
    assert.equal(platformPendingBefore?.availableBalancePaise, 0);

    const completion = await fixture.completeRepairUseCase.execute(
        "emreq_1",
        "mech_1",
        {
            workPerformed: "Replaced alternator belt and tested charging voltage.",
        }
    );

    assert.equal(completion.request.status, "completed");
    assert.equal(completion.repair.status, "completed");

    const allocation =
        await fixture.allocationRepo.findByEmergencyPaymentId("empay_1");
    assert.ok(allocation?.settledAt);
    assert.equal(allocation?.settlementStatus, "settled");

    const mechAfter = await fixture.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    const platformAfter = await fixture.walletRepo.findByOwner(
        "platform_revenue",
        SYSTEM_PLATFORM_REVENUE_OWNER_KEY
    );
    const adminAfter = await fixture.walletRepo.findByOwner(
        "admin",
        SYSTEM_ADMIN_POOL_OWNER_KEY
    );

    assert.equal(mechAfter?.pendingBalancePaise, 0);
    assert.equal(mechAfter?.availableBalancePaise, 112500);
    assert.equal(mechAfter?.totalEarningsPaise, 112500);
    assert.equal(platformAfter?.pendingBalancePaise, 0);
    assert.equal(platformAfter?.availableBalancePaise, 12500);
    assert.equal(platformAfter?.totalEarningsPaise, 12500);
    assert.equal(adminAfter, null);

    // 2 Stage-1 pending entries + 4 Stage-2 release entries (2 mechanic + 2 platform)
    assert.equal(fixture.store.txs.length, 6);
    const mechCredit = fixture.store.txs.find(
        (t) =>
            t.ownerRole === "mechanic" &&
            t.direction === "credit" &&
            t.balanceBucket === "available"
    );
    const platCredit = fixture.store.txs.find(
        (t) =>
            t.ownerRole === "platform_revenue" &&
            t.direction === "credit" &&
            t.balanceBucket === "available"
    );
    assert.equal(mechCredit?.type, "EMERGENCY_EARNING_RELEASED");
    assert.equal(mechCredit?.amountPaise, 112500);
    assert.equal(platCredit?.type, "EMERGENCY_PLATFORM_REVENUE_CREDITED");
    assert.equal(platCredit?.amountPaise, 12500);
    assert.ok(fixture.locationStore.deletedIds.includes("emreq_1"));
    assert.equal(fixture.notifications.length, 1);
    assert.equal(fixture.notifications[0]?.eventName, "emergency_repair_updated");

    // Duplicate & concurrent completions reject cleanly without double-releasing
    await assert.rejects(
        () =>
            fixture.completeRepairUseCase.execute("emreq_1", "mech_1", {
                workPerformed: "Duplicate completion attempt",
            }),
        (err: Error & { code?: string }) => err.code === "REQUEST_ALREADY_COMPLETED"
    );
    assert.equal(fixture.store.txs.length, 6);
    // Concurrent repair completions allow at most one settlement
    const concFixture = createFixture({ amount: 500 });
    await concFixture.verifyUseCase.execute("emreq_1", "cust_1", {
        razorpayOrderId: "order_cp1_1",
        razorpayPaymentId: "pay_conc_1",
        razorpaySignature: "sig_ok",
    });
    const concurrentResults = await Promise.allSettled([
        concFixture.completeRepairUseCase.execute("emreq_1", "mech_1", {
            workPerformed: "Concurrent completion attempt 1",
        }),
        concFixture.completeRepairUseCase.execute("emreq_1", "mech_1", {
            workPerformed: "Concurrent completion attempt 2",
        }),
    ]);
    assert.equal(
        concurrentResults.filter((r) => r.status === "fulfilled").length,
        1
    );
    assert.equal(
        concurrentResults.filter((r) => r.status === "rejected").length,
        1
    );
    assert.equal(
        (
            await concFixture.walletRepo.findByOwner(
                "mechanic",
                buildUserWalletOwnerKey("mech_1")
            )
        )?.availableBalancePaise,
        45000
    );
    assert.equal(
        (
            await concFixture.walletRepo.findByOwner(
                "platform_revenue",
                SYSTEM_PLATFORM_REVENUE_OWNER_KEY
            )
        )?.availableBalancePaise,
        5000
    );
    assert.equal(concFixture.store.txs.length, 6);
});

test("CompleteEmergencyRepairUseCase rolls back cleanly on missing allocation, missing Stage 1 ledger, or insufficient pending balance", async () => {
    // 1. Missing allocation
    const noAlloc = createFixture({ amount: 500 });
    noAlloc.store.payments.set(
        "empay_1",
        new EmergencyPayment({
            ...noAlloc.store.payments.get("empay_1")!.toObject(),
            status: "paid",
            razorpayPaymentId: "pay_Paid",
        })
    );
    await assert.rejects(
        () =>
            noAlloc.completeRepairUseCase.execute("emreq_1", "mech_1", {
                workPerformed: "Attempt without allocation",
            }),
        (err: Error & { code?: string }) =>
            err.code === "EMERGENCY_ALLOCATION_MISSING"
    );
    assert.equal(noAlloc.store.requests.get("emreq_1")?.status, "arrived");
    assert.equal(noAlloc.store.repairs.get("emreq_1")?.status, "in_progress");
    assert.equal(noAlloc.locationStore.deletedIds.length, 0);
    assert.equal(noAlloc.notifications.length, 0);

    // 2. Insufficient pending balance
    const lowBalance = createFixture({ amount: 500 });
    await lowBalance.verifyUseCase.execute("emreq_1", "cust_1", {
        razorpayOrderId: "order_cp1_1",
        razorpayPaymentId: "pay_ok",
        razorpaySignature: "sig_ok",
    });
    const mechW = await lowBalance.walletRepo.findByOwner(
        "mechanic",
        buildUserWalletOwnerKey("mech_1")
    );
    lowBalance.store.wallets.set(
        mechW!.id!,
        Wallet.create({ ...mechW!.toObject(), pendingBalancePaise: 100 })
    );
    await assert.rejects(
        () =>
            lowBalance.completeRepairUseCase.execute("emreq_1", "mech_1", {
                workPerformed: "Attempt with corrupted pending balance",
            }),
        (err: Error & { code?: string }) =>
            err.code === "INSUFFICIENT_PENDING_WALLET_BALANCE"
    );
    assert.equal(lowBalance.store.requests.get("emreq_1")?.status, "arrived");
    assert.equal(lowBalance.store.repairs.get("emreq_1")?.status, "in_progress");
    assert.equal(
        lowBalance.store.allocations.get("ealloc_1")?.settlementStatus ??
            (await lowBalance.allocationRepo.findByEmergencyPaymentId("empay_1"))
                ?.settlementStatus,
        "pending_wallet_credited"
    );
    assert.equal(lowBalance.locationStore.deletedIds.length, 0);
    assert.equal(lowBalance.notifications.length, 0);

    // 3. Missing Stage 1 ledger entry
    const missingLedger = createFixture({ amount: 500 });
    await missingLedger.verifyUseCase.execute("emreq_1", "cust_1", {
        razorpayOrderId: "order_cp1_1",
        razorpayPaymentId: "pay_ok2",
        razorpaySignature: "sig_ok",
    });
    missingLedger.store.txs.pop();
    await assert.rejects(
        () =>
            missingLedger.completeRepairUseCase.execute("emreq_1", "mech_1", {
                workPerformed: "Attempt with missing Stage 1 ledger",
            }),
        (err: Error & { code?: string }) =>
            err.code === "PENDING_LEDGER_ENTRY_MISSING"
    );
    assert.equal(missingLedger.store.requests.get("emreq_1")?.status, "arrived");
    assert.equal(missingLedger.locationStore.deletedIds.length, 0);
});

test("VerifyEmergencyPaymentUseCase rejects authorized-only payments without marking failed, and flags captured mismatches for reconciliation", async () => {
    // 1. Authorized but uncaptured payment stays recoverable and later settles via webhook
    const authFixture = createFixture({
        amount: 483,
        gatewayOptions: { captureStatus: "authorized" },
    });

    await assert.rejects(
        () =>
            authFixture.verifyUseCase.execute("emreq_1", "cust_1", {
                razorpayOrderId: "order_cp1_1",
                razorpayPaymentId: "pay_auth_only",
                razorpaySignature: "sig_ok",
            }),
        (err: Error & { code?: string }) => err.code === "PAYMENT_NOT_CAPTURED"
    );
    assert.equal(authFixture.store.payments.get("empay_1")?.status, "pending");
    assert.equal(authFixture.store.estimates.get("emest_1")?.status, "approved");
    assert.equal(authFixture.store.allocations.size, 0);
    assert.equal(authFixture.store.wallets.size, 0);

    // Same payment subsequently captured via webhook recovers cleanly
    const wh = buildWebhookPayload("payment.captured", "order_cp1_1", "pay_auth_only", 48300);
    const whRes = await authFixture.webhookUseCase.execute(
        wh.rawBody,
        wh.signature,
        wh.payload
    );
    assert.equal(whRes.processed, true);
    assert.equal(authFixture.store.payments.get("empay_1")?.status, "paid");

    // 2. Externally captured payment with amount mismatch stays visible as requires_reconciliation
    const mismatchVerifyFixture = createFixture({
        amount: 483,
        gatewayOptions: { captureStatus: "captured", amountPaise: 40000 },
    });
    await assert.rejects(
        () =>
            mismatchVerifyFixture.verifyUseCase.execute("emreq_1", "cust_1", {
                razorpayOrderId: "order_cp1_1",
                razorpayPaymentId: "pay_cap_mismatch",
                razorpaySignature: "sig_ok",
            }),
        BadRequest
    );
    const reconVerifyPayment = mismatchVerifyFixture.store.payments.get("empay_1");
    assert.equal(reconVerifyPayment?.status, "requires_reconciliation");
    assert.equal(reconVerifyPayment?.razorpayPaymentId, "pay_cap_mismatch");
    assert.match(reconVerifyPayment?.failureReason ?? "", /mismatch/i);

    await assert.rejects(
        () => mismatchVerifyFixture.createOrderUseCase.execute("emreq_1", "cust_1"),
        (err: Error & { code?: string }) =>
            err.code === "EMERGENCY_PAYMENT_RECONCILIATION_REQUIRED"
    );

    // 3. Webhook captured emergency payment with rejected estimate flags requires_reconciliation
    const whMismatchFixture = createFixture({ amount: 483 });
    whMismatchFixture.store.estimates.set(
        "emest_1",
        new EmergencyEstimate({
            ...whMismatchFixture.store.estimates.get("emest_1")!.toObject(),
            status: "rejected",
        })
    );
    const badWh = buildWebhookPayload(
        "payment.captured",
        "order_cp1_1",
        "pay_wh_superseded",
        48300
    );
    const reconWhRes = await whMismatchFixture.webhookUseCase.execute(
        badWh.rawBody,
        badWh.signature,
        badWh.payload
    );
    assert.equal(reconWhRes.received, true);
    assert.equal(reconWhRes.processed, false);
    const reconWhPayment = whMismatchFixture.store.payments.get("empay_1");
    assert.equal(reconWhPayment?.status, "requires_reconciliation");
    assert.equal(reconWhPayment?.razorpayPaymentId, "pay_wh_superseded");
});
