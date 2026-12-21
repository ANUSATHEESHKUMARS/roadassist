import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Types } from "mongoose";

import { Complaint, type ComplaintProps } from "../src/domain/complaint/Complaint.js";
import {
    OPEN_COMPLAINT_STATUSES,
    type ComplaintCategory,
    type ComplaintServiceType,
    type DisciplinaryAction,
} from "../src/domain/complaint/ComplaintTypes.js";
import type {
    AdminComplaintFilter,
    AdminComplaintStats,
    ClaimComplaintParams,
    CustomerComplaintFilter,
    IComplaintRepository,
    MechanicComplaintFilter,
    RequestMechanicResponseParams,
    ResolveComplaintPersistenceParams,
    SubmitMechanicResponseParams,
} from "../src/domain/repositories/IComplaintRepository.js";
import type { IMechanicDisciplinaryRepository } from "../src/domain/repositories/IMechanicDisciplinaryRepository.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import { MechanicApplication } from "../src/domain/User/entities/MechanicApplication.js";
import { User } from "../src/domain/User/entities/User.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import { EmergencyRequest } from "../src/domain/User/entities/EmergencyRequest.js";
import { Booking } from "../src/domain/User/entities/Booking.js";
import { MechanicAvailability } from "../src/domain/User/entities/MechanicAvailability.js";
import { MechanicSchedule } from "../src/domain/User/entities/MechanicSchedule.js";
import { MechanicCategory } from "../src/domain/User/entities/MechanicCategory.js";
import { SUSPENSION_DURATION_DAYS, SUSPENSION_DURATION_MS } from "../src/application/constants/complaintConfig.js";
import { MechanicDisciplinaryPolicyService } from "../src/application/services/MechanicDisciplinaryPolicyService.js";
import { MechanicOperationalEligibilityService } from "../src/application/services/MechanicOperationalEligibilityService.js";
import { EmergencyEligibilityService } from "../src/application/services/EmergencyEligibilityService.js";
import { MechanicApplicationMapper } from "../src/application/mappers/MechanicApplicationMapper.js";
import { ComplaintValidator } from "../src/application/validators/ComplaintValidator.js";
import {
    CreateComplaintUseCase,
    GetCustomerComplaintDetailsUseCase,
    GetCustomerComplaintsUseCase,
    UploadComplaintEvidenceUseCase,
} from "../src/application/useCase/complaint/CustomerComplaintUseCases.js";
import {
    GetMechanicComplaintDetailsUseCase,
    GetMechanicComplaintsUseCase,
    GetMechanicDisciplinaryStatusUseCase,
    SubmitMechanicResponseUseCase,
} from "../src/application/useCase/complaint/MechanicComplaintUseCases.js";
import {
    ClaimComplaintInvestigationUseCase,
    GetAdminComplaintDetailsUseCase,
    GetAdminComplaintsUseCase,
    RequestMechanicResponseUseCase,
    ResolveComplaintUseCase,
} from "../src/application/useCase/complaint/AdminComplaintUseCases.js";
import { UpdateMechanicAvailabilityUseCase } from "../src/application/useCase/mechanic/UpdateMechanicAvailabilityUseCase.js";
import { GetNearbyEmergencyRequestsUseCase } from "../src/application/useCase/mechanic/GetNearbyEmergencyRequestsUseCase.js";
import { AcceptEmergencyRequestUseCase } from "../src/application/useCase/mechanic/AcceptEmergencyRequestUseCase.js";
import { DiscoverAvailableMechanicsUseCase } from "../src/application/useCase/booking/DiscoverAvailableMechanicsUseCase.js";
import { CreateBookingReservationUseCase } from "../src/application/useCase/booking/CreateBookingReservationUseCase.js";
import { CreateSlotBookingUseCase } from "../src/application/useCase/user/CreateSlotBookingUseCase.js";
import { CreatePaymentOrderUseCase } from "../src/application/useCase/booking/CreatePaymentOrderUseCase.js";
import type { IComplaintNotificationService } from "../src/application/interfaces/complaint/IComplaintNotificationService.js";
import type { ITransactionManager } from "../src/infrastructure/databases/interface/IMongoTransactionManger.js";
import type { ITransactionContext } from "../src/infrastructure/databases/interface/ITransactionContext.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

const oid = () => new Types.ObjectId().toString();

class FakeComplaintRepository implements IComplaintRepository {
    public store = new Map<string, Complaint>();

    private clone(c: Complaint): Complaint {
        return Complaint.create({
            id: c.id!,
            complaintRef: c.complaintRef!,
            customerId: c.customerId,
            mechanicId: c.mechanicId,
            originalServiceId: c.originalServiceId,
            serviceType: c.serviceType,
            category: c.category,
            description: c.description,
            evidenceAttachments: c.evidenceAttachments,
            status: c.status,
            ...(c.assignedAdminId !== undefined ? { assignedAdminId: c.assignedAdminId } : {}),
            ...(c.claimedAt !== undefined ? { claimedAt: c.claimedAt } : {}),
            ...(c.responseRequestedAt !== undefined ? { responseRequestedAt: c.responseRequestedAt } : {}),
            ...(c.responseRequestedBy !== undefined ? { responseRequestedBy: c.responseRequestedBy } : {}),
            ...(c.responseRequestNote !== undefined ? { responseRequestNote: c.responseRequestNote } : {}),
            ...(c.mechanicResponse !== undefined ? { mechanicResponse: c.mechanicResponse } : {}),
            mechanicResponseEvidence: c.mechanicResponseEvidence,
            ...(c.mechanicRespondedAt !== undefined ? { mechanicRespondedAt: c.mechanicRespondedAt } : {}),
            ...(c.disciplinaryAction !== undefined ? { disciplinaryAction: c.disciplinaryAction } : {}),
            ...(c.violationNumber !== undefined ? { violationNumber: c.violationNumber } : {}),
            ...(c.suspensionStartedAt !== undefined ? { suspensionStartedAt: c.suspensionStartedAt } : {}),
            ...(c.suspensionEndsAt !== undefined ? { suspensionEndsAt: c.suspensionEndsAt } : {}),
            ...(c.investigationDecisionReason !== undefined ? { investigationDecisionReason: c.investigationDecisionReason } : {}),
            ...(c.reviewingAdminId !== undefined ? { reviewingAdminId: c.reviewingAdminId } : {}),
            ...(c.reviewedAt !== undefined ? { reviewedAt: c.reviewedAt } : {}),
            investigationHistory: c.investigationHistory,
            createdAt: c.createdAt ?? new Date(),
            updatedAt: c.updatedAt ?? new Date(),
        });
    }

    async create(complaint: Complaint): Promise<Complaint> {
        for (const existing of this.store.values()) {
            const samePair =
                existing.serviceType === complaint.serviceType &&
                existing.originalServiceId === complaint.originalServiceId &&
                existing.mechanicId === complaint.mechanicId;
            if (samePair && OPEN_COMPLAINT_STATUSES.includes(existing.status)) {
                throw new ConflictError("Duplicate open complaint", "DUPLICATE_COMPLAINT");
            }
            if (samePair && existing.status === "substantiated") {
                throw new ConflictError("Duplicate substantiated incident", "DUPLICATE_COMPLAINT");
            }
        }
        const id = complaint.id ?? oid();
        const saved = Complaint.create({
            id,
            complaintRef: complaint.complaintRef ?? `CMP-${id.slice(-6).toUpperCase()}`,
            customerId: complaint.customerId,
            mechanicId: complaint.mechanicId,
            originalServiceId: complaint.originalServiceId,
            serviceType: complaint.serviceType,
            category: complaint.category,
            description: complaint.description,
            evidenceAttachments: complaint.evidenceAttachments,
            status: complaint.status,
            investigationHistory: complaint.investigationHistory,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        this.store.set(id, saved);
        return this.clone(saved);
    }

    async findById(id: string): Promise<Complaint | null> {
        const found = this.store.get(id);
        return found ? this.clone(found) : null;
    }

    async findOpenByServiceAndMechanic(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        mechanicId: string
    ): Promise<Complaint | null> {
        for (const c of this.store.values()) {
            if (
                c.serviceType === serviceType &&
                c.originalServiceId === originalServiceId &&
                c.mechanicId === mechanicId &&
                OPEN_COMPLAINT_STATUSES.includes(c.status)
            ) {
                return this.clone(c);
            }
        }
        return null;
    }

    async findSubstantiatedByServiceAndMechanic(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        mechanicId: string
    ): Promise<Complaint | null> {
        for (const c of this.store.values()) {
            if (
                c.serviceType === serviceType &&
                c.originalServiceId === originalServiceId &&
                c.mechanicId === mechanicId &&
                c.status === "substantiated"
            ) {
                return this.clone(c);
            }
        }
        return null;
    }

    async findLatestByServiceAndCustomer(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        customerId: string
    ): Promise<Complaint | null> {
        const matches = Array.from(this.store.values()).filter(
            (c) =>
                c.serviceType === serviceType &&
                c.originalServiceId === originalServiceId &&
                c.customerId === customerId
        );
        const last = matches.at(-1);
        return last ? this.clone(last) : null;
    }

    async findByCustomer(filter: CustomerComplaintFilter) {
        const list = Array.from(this.store.values()).filter(
            (c) =>
                c.customerId === filter.customerId &&
                (!filter.status || c.status === filter.status) &&
                (!filter.serviceType || c.serviceType === filter.serviceType)
        );
        return {
            items: list.map((c) => this.clone(c)),
            pagination: {
                page: filter.page,
                limit: filter.limit,
                total: list.length,
                totalPages: Math.ceil(list.length / filter.limit),
            },
        };
    }

    async findByMechanic(filter: MechanicComplaintFilter) {
        const list = Array.from(this.store.values()).filter(
            (c) =>
                c.mechanicId === filter.mechanicId &&
                (!filter.status || c.status === filter.status)
        );
        return {
            items: list.map((c) => this.clone(c)),
            pagination: {
                page: filter.page,
                limit: filter.limit,
                total: list.length,
                totalPages: Math.ceil(list.length / filter.limit),
            },
        };
    }

    async findVerifiedViolationsByMechanic(mechanicId: string): Promise<Complaint[]> {
        return Array.from(this.store.values())
            .filter((c) => c.mechanicId === mechanicId && c.status === "substantiated")
            .sort((a, b) => (b.violationNumber ?? 0) - (a.violationNumber ?? 0))
            .map((c) => this.clone(c));
    }

    async findForAdmin(filter: AdminComplaintFilter) {
        const list = Array.from(this.store.values()).filter(
            (c) =>
                (!filter.status || c.status === filter.status) &&
                (!filter.category || c.category === filter.category) &&
                (!filter.serviceType || c.serviceType === filter.serviceType) &&
                (!filter.mechanicId || c.mechanicId === filter.mechanicId)
        );
        return {
            items: list.map((c) => this.clone(c)),
            pagination: {
                page: filter.page,
                limit: filter.limit,
                total: list.length,
                totalPages: Math.ceil(list.length / filter.limit),
            },
        };
    }

    async getAdminStats(): Promise<AdminComplaintStats> {
        const all = Array.from(this.store.values());
        return {
            total: all.length,
            pending: all.filter((c) => c.status === "pending").length,
            underReview: all.filter((c) => c.status === "under_review").length,
            awaitingMechanicResponse: all.filter(
                (c) => c.status === "awaiting_mechanic_response"
            ).length,
            substantiated: all.filter((c) => c.status === "substantiated").length,
            dismissed: all.filter((c) => c.status === "dismissed").length,
        };
    }

    async claimForInvestigation(params: ClaimComplaintParams): Promise<Complaint | null> {
        const existing = this.store.get(params.complaintId);
        if (!existing) return null;
        if (params.expectedAssignedAdminId) {
            if (existing.assignedAdminId !== params.expectedAssignedAdminId) return null;
        } else if (existing.status !== "pending" || existing.assignedAdminId) {
            return null;
        }
        const toProps = (c: Complaint): ComplaintProps =>
            (c as unknown as { props: ComplaintProps }).props;
        const updated = Complaint.create({
            ...toProps(existing),
            assignedAdminId: params.adminId,
            status: params.expectedAssignedAdminId ? existing.status : "under_review",
            claimedAt: existing.claimedAt ?? params.now,
            investigationHistory: [...existing.investigationHistory, params.auditEntry],
            updatedAt: params.now,
        });
        this.store.set(updated.id!, updated);
        return this.clone(updated);
    }

    async requestMechanicResponse(params: RequestMechanicResponseParams): Promise<Complaint | null> {
        const existing = this.store.get(params.complaintId);
        if (!existing || !["pending", "under_review"].includes(existing.status)) return null;
        const toProps = (c: Complaint): ComplaintProps =>
            (c as unknown as { props: ComplaintProps }).props;
        const updated = Complaint.create({
            ...toProps(existing),
            assignedAdminId: params.adminId,
            status: "awaiting_mechanic_response",
            responseRequestedAt: params.now,
            responseRequestedBy: params.adminId,
            ...(params.note !== undefined ? { responseRequestNote: params.note } : {}),
            investigationHistory: [
                ...existing.investigationHistory,
                ...(params.reassignmentAuditEntry ? [params.reassignmentAuditEntry] : []),
                params.auditEntry,
            ],
        });
        this.store.set(updated.id!, updated);
        return this.clone(updated);
    }

    async submitMechanicResponse(params: SubmitMechanicResponseParams): Promise<Complaint | null> {
        const existing = this.store.get(params.complaintId);
        if (
            !existing ||
            existing.mechanicId !== params.mechanicId ||
            !OPEN_COMPLAINT_STATUSES.includes(existing.status)
        ) {
            return null;
        }
        const toProps = (c: Complaint): ComplaintProps =>
            (c as unknown as { props: ComplaintProps }).props;
        const updated = Complaint.create({
            ...toProps(existing),
            mechanicResponse: params.responseText,
            mechanicResponseEvidence: [
                ...existing.mechanicResponseEvidence,
                ...params.evidenceAttachments,
            ],
            mechanicRespondedAt: params.now,
            status: "under_review",
            investigationHistory: [...existing.investigationHistory, params.auditEntry],
        });
        this.store.set(updated.id!, updated);
        return this.clone(updated);
    }

    async resolveComplaintAtomic(params: ResolveComplaintPersistenceParams): Promise<Complaint | null> {
        const existing = this.store.get(params.complaintId);
        if (!existing || !OPEN_COMPLAINT_STATUSES.includes(existing.status)) {
            return null;
        }
        if (params.decision === "substantiated") {
            for (const c of this.store.values()) {
                if (
                    c.id !== existing.id &&
                    c.serviceType === existing.serviceType &&
                    c.originalServiceId === existing.originalServiceId &&
                    c.mechanicId === existing.mechanicId &&
                    c.status === "substantiated"
                ) {
                    throw new ConflictError("Duplicate substantiated incident", "DUPLICATE_SUBSTANTIATED_INCIDENT");
                }
            }
        }
        const toProps = (c: Complaint): ComplaintProps =>
            (c as unknown as { props: ComplaintProps }).props;
        const updated = Complaint.create({
            ...toProps(existing),
            status: params.decision,
            reviewingAdminId: params.reviewingAdminId,
            investigationDecisionReason: params.reason,
            reviewedAt: params.now,
            ...(params.disciplinaryAction !== undefined ? { disciplinaryAction: params.disciplinaryAction } : {}),
            ...(params.violationNumber !== undefined ? { violationNumber: params.violationNumber } : {}),
            ...(params.suspensionStartedAt !== undefined ? { suspensionStartedAt: params.suspensionStartedAt } : {}),
            ...(params.suspensionEndsAt !== undefined ? { suspensionEndsAt: params.suspensionEndsAt } : {}),
            investigationHistory: [...existing.investigationHistory, ...params.auditEntries],
        });
        this.store.set(updated.id!, updated);
        return this.clone(updated);
    }
}

class FakeMechanicAppAndDisciplinaryRepo
    implements IMechanicApplicationRepository, IMechanicDisciplinaryRepository
{
    public apps = new Map<string, MechanicApplication>();
    private txChain: Promise<unknown> = Promise.resolve();

    async create(app: MechanicApplication): Promise<MechanicApplication> {
        this.apps.set(app.userId, app);
        return app;
    }
    async findById(id: string) {
        return Array.from(this.apps.values()).find((a) => a.id === id) ?? null;
    }
    async findByUserId(userId: string) {
        return this.apps.get(userId) ?? null;
    }
    async update(id: string, app: MechanicApplication) {
        // Mirrors real MongoMechanicApplicationRepository: mapper omits disciplinary fields!
        const existing = await this.findById(id);
        if (!existing) return null;
        const persistence = MechanicApplicationMapper.toPersistence(app) as Record<string, unknown>;
        assert.equal("operationalStatus" in persistence, false);
        assert.equal("violationCount" in persistence, false);
        const merged = new MechanicApplication({
            ...((app as unknown as { props: ConstructorParameters<typeof MechanicApplication>[0] }).props),
            operationalStatus: existing.operationalStatus,
            violationCount: existing.violationCount,
            ...(existing.suspendedAt ? { suspendedAt: existing.suspendedAt } : {}),
            ...(existing.suspendedUntil ? { suspendedUntil: existing.suspendedUntil } : {}),
            ...(existing.bannedAt ? { bannedAt: existing.bannedAt } : {}),
        });
        this.apps.set(merged.userId, merged);
        return merged;
    }
    async updateServiceLocation() {
        return null;
    }
    async findByStatus(status: MechanicApplication["status"]) {
        return Array.from(this.apps.values()).filter((a) => a.status === status);
    }
    async findByUserIds(ids: string[]) {
        return ids.map((id) => this.apps.get(id)).filter((a): a is MechanicApplication => Boolean(a));
    }

    async applyDisciplinaryViolationAtomic(params: {
        mechanicId: string;
        adminId: string;
        reason: string;
        now: Date;
    }) {
        // Serialize atomic updates just like MongoDB document write locks + retry loop
        const run = async () => {
            const current = this.apps.get(params.mechanicId);
            if (!current || current.status !== "approved") return null;

            const committedCount = current.violationCount + 1;
            const evaluation = MechanicDisciplinaryPolicyService.evaluateForCommittedViolationCount(
                committedCount,
                {
                    operationalStatus: current.operationalStatus,
                    ...(current.suspendedAt ? { suspendedAt: current.suspendedAt } : {}),
                    ...(current.suspendedUntil ? { suspendedUntil: current.suspendedUntil } : {}),
                    ...(current.bannedAt ? { bannedAt: current.bannedAt } : {}),
                },
                params.now
            );

            const updated = new MechanicApplication({
                ...((current as unknown as { props: ConstructorParameters<typeof MechanicApplication>[0] }).props),
                violationCount: committedCount,
                operationalStatus: evaluation.nextOperationalStatus,
                disciplinaryReason: params.reason,
                disciplinaryUpdatedBy: params.adminId,
                disciplinaryUpdatedAt: params.now,
                ...(evaluation.suspensionStartedAt ? { suspendedAt: evaluation.suspensionStartedAt } : {}),
                ...(evaluation.suspensionEndsAt ? { suspendedUntil: evaluation.suspensionEndsAt } : {}),
                ...(evaluation.bannedAt ? { bannedAt: evaluation.bannedAt } : {}),
            });
            this.apps.set(params.mechanicId, updated);
            return { application: updated, evaluation };
        };

        const p = this.txChain.then(run, run);
        this.txChain = p;
        return p;
    }
}

function makeTxManager(
    complaintRepo: FakeComplaintRepository,
    appRepo: FakeMechanicAppAndDisciplinaryRepo
): ITransactionManager {
    let lock = Promise.resolve();
    return {
        execute<T>(op: (tx: ITransactionContext) => Promise<T>): Promise<T> {
            const run = async () => {
                const cSnapshot = new Map(complaintRepo.store);
                const aSnapshot = new Map(appRepo.apps);
                try {
                    return await op({} as ITransactionContext);
                } catch (err) {
                    complaintRepo.store = cSnapshot;
                    appRepo.apps = aSnapshot;
                    throw err;
                }
            };
            const next = lock.then(run, run);
            lock = next.then(() => undefined, () => undefined);
            return next;
        },
    };
}

function makeUser(userId: string, name: string, roles: Array<"user" | "mechanic" | "admin"> = ["user"], status: "active" | "blocked" = "active") {
    return new User(name, `${userId}@test.com`, "9999999999", "hash", roles, userId, undefined, "LOCAL", status, roles[0]!);
}

function makeMechanicApp(mechanicId: string, overrides?: Partial<ConstructorParameters<typeof MechanicApplication>[0]>) {
    return new MechanicApplication({
        id: oid(),
        userId: mechanicId,
        status: "approved",
        supportedVehicleTypes: ["car", "bike"],
        serviceOffered: ["battery", "electrical", "Battery Jump-Start"],
        specializations: [],
        serviceModel: "mobile",
        latitude: 9.9312,
        longitude: 76.2673,
        serviceRadiusKm: 15,
        experienceYears: 5,
        ...overrides,
    });
}

test("Complaint creation covers valid emergency/scheduled submissions, authorization, duplicates, evidence validation & MIME magic bytes", async () => {
    const customerId = oid();
    const otherCustomerId = oid();
    const mechanicId = oid();
    const adminId = oid();
    const emId = oid();
    const unassignedEmId = oid();
    const bkId = oid();
    const vehicleId = oid();

    const complaintRepo = new FakeComplaintRepository();
    const users = new Map<string, User>([
        [customerId, makeUser(customerId, "Alice Customer", ["user"])],
        [otherCustomerId, makeUser(otherCustomerId, "Bob Other", ["user"])],
        [mechanicId, makeUser(mechanicId, "Mike Mechanic", ["user", "mechanic"])],
        [adminId, makeUser(adminId, "Ada Admin", ["user", "admin"])],
    ]);

    const userRepo = {
        findById: async (id: string) => users.get(id) ?? null,
        findByIds: async (ids: string[]) => ids.map((i) => users.get(i)).filter((u): u is User => Boolean(u)),
    } as never;

    const emergencyStore = new Map<string, EmergencyRequest>([
        [emId, new EmergencyRequest(customerId, vehicleId, { latitude: 9.93, longitude: 76.26 }, "battery", "Dead Battery", "Needs jumpstart", [], "completed", mechanicId, [], emId)],
        [unassignedEmId, new EmergencyRequest(customerId, vehicleId, { latitude: 9.93, longitude: 76.26 }, "battery", "Searching", "Waiting", [], "searching", null, [], unassignedEmId)],
    ]);
    const bookingStore = new Map<string, Booking>([
        [bkId, Booking.create({ id: bkId, userId: customerId, vehicleId, mechanicId, bookingType: "scheduled", serviceType: "Battery Jump-Start", serviceAddress: "MG Road", latitude: 9.93, longitude: 76.26, scheduledDate: new Date(), slot: "morning", bookingAmount: 800, status: "completed" })],
    ]);

    const notifications: string[] = [];
    const notifier: IComplaintNotificationService = {
        notifyComplaintSubmitted: async () => { notifications.push("submitted"); },
        notifyInvestigationClaimed: async () => { notifications.push("claimed"); },
        notifyMechanicResponseRequested: async () => { notifications.push("response_requested"); },
        notifyMechanicResponseSubmitted: async () => { notifications.push("mechanic_responded"); },
        notifyComplaintDismissed: async () => { notifications.push("dismissed"); },
        notifyComplaintSubstantiatedAndDisciplinaryApplied: async () => { notifications.push("substantiated"); },
    };

    const deletedKeys: string[] = [];
    const fakeStorage = {
        upload: async (_b: Buffer, folder: string) => `${folder}/file.png`,
        uploadPrivateAttachment: async (_b: Buffer, folder: string) => ({ storageKey: `${folder}/${oid()}.png` }),
        getUrl: async (k: string) => `https://signed.local/${k}`,
        delete: async (k: string) => { deletedKeys.push(k); },
    };

    const uploadUC = new UploadComplaintEvidenceUseCase(fakeStorage);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const exeMagic = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);

    const uploaded = await uploadUC.execute(customerId, "customer", [{
        fieldname: "files",
        originalname: "receipt.png",
        encoding: "7bit",
        mimetype: "image/png",
        buffer: pngMagic,
        size: pngMagic.length,
    } as Express.Multer.File]);
    assert.equal(uploaded.length, 1);
    assert.ok(uploaded[0]!.storageKey.startsWith(`complaints/${customerId}/customer/`));

    await assert.rejects(
        () => uploadUC.execute(customerId, "customer", [{
            fieldname: "files",
            originalname: "evil.png",
            mimetype: "image/png",
            buffer: exeMagic,
            size: exeMagic.length,
        } as Express.Multer.File]),
        /Only verified JPEG, PNG, WebP, or PDF/
    );

    const createUC = new CreateComplaintUseCase(
        complaintRepo,
        userRepo,
        { findById: async (id: string) => emergencyStore.get(id) ?? null } as never,
        { findById: async (id: string) => bookingStore.get(id) ?? null } as never,
        fakeStorage,
        notifier
    );

    // 1. Valid scheduled complaint
    const schedComplaint = await createUC.execute(customerId, {
        serviceId: bkId,
        serviceType: "scheduled",
        category: "overcharging",
        description: "Mechanic demanded extra cash above booked service charge.",
        evidenceAttachments: uploaded,
    });
    assert.equal(schedComplaint.status, "pending");
    assert.equal(schedComplaint.mechanicId, mechanicId);
    assert.equal(schedComplaint.evidenceAttachments[0]?.signedUrl?.startsWith("https://signed.local/"), true);

    // 2. Valid emergency complaint
    const emComplaint = await createUC.execute(customerId, {
        serviceId: emId,
        serviceType: "emergency",
        category: "fake_parts",
        description: "Installed used substandard spare battery clamp instead of new.",
    });
    assert.equal(emComplaint.status, "pending");

    // 3. Another customer's service
    await assert.rejects(
        () => createUC.execute(otherCustomerId, {
            serviceId: bkId,
            serviceType: "scheduled",
            category: "fraud",
            description: "Trying to complain on someone else service.",
        }),
        /only report a problem for your own/
    );

    // 4-7. Invalid service ID / category / description / unassigned service
    await assert.rejects(() => createUC.execute(customerId, { serviceId: "bad-id", serviceType: "scheduled", category: "fraud", description: "Valid length description here" }), /Invalid service ID/);
    await assert.rejects(() => createUC.execute(customerId, { serviceId: emId, serviceType: "emergency", category: "made_up" as ComplaintCategory, description: "Valid length description here" }), /Invalid complaint category/);
    await assert.rejects(() => createUC.execute(customerId, { serviceId: emId, serviceType: "emergency", category: "fraud", description: "short" }), /at least 10 characters/);
    await assert.rejects(() => createUC.execute(customerId, { serviceId: unassignedEmId, serviceType: "emergency", category: "fraud", description: "Valid length description here" }), /no mechanic was assigned/);

    // 8. Duplicate open complaint
    await assert.rejects(
        () => createUC.execute(customerId, { serviceId: bkId, serviceType: "scheduled", category: "fraud", description: "Duplicate complaint against same booking." }),
        ConflictError
    );

    // 10-11. Unauthorized evidence key prefix
    await assert.rejects(
        () => createUC.execute(customerId, {
            serviceId: emId,
            serviceType: "emergency",
            category: "fraud",
            description: "Valid complaint trying foreign S3 key.",
            evidenceAttachments: [{ storageKey: `complaints/${otherCustomerId}/customer/stolen.png`, originalName: "stolen.png", mimeType: "image/png", sizeBytes: 100 }],
        }),
        /Unauthorized or invalid evidence storage key/
    );

    // 12. Customer ownership check on detail view
    const custDetailUC = new GetCustomerComplaintDetailsUseCase(complaintRepo, userRepo, fakeStorage);
    await assert.rejects(() => custDetailUC.execute(otherCustomerId, schedComplaint.id), ForbiddenError);
    const listRes = await new GetCustomerComplaintsUseCase(complaintRepo, userRepo).execute(customerId, { page: 1, limit: 10 });
    assert.equal(listRes.items.length, 2);
    assert.equal(deletedKeys.length, 0);
});

test("Four-stage disciplinary policy, suspension expiry, permanent ban immutability, concurrency & rollback", async () => {
    const customerId = oid();
    const mechanicId = oid();
    const admin1Id = oid();
    const admin2Id = oid();

    const complaintRepo = new FakeComplaintRepository();
    const appRepo = new FakeMechanicAppAndDisciplinaryRepo();
    await appRepo.create(makeMechanicApp(mechanicId));

    const users = new Map<string, User>([
        [customerId, makeUser(customerId, "Customer One", ["user"])],
        [mechanicId, makeUser(mechanicId, "Mechanic Target", ["user", "mechanic"])],
        [admin1Id, makeUser(admin1Id, "Admin One", ["user", "admin"])],
        [admin2Id, makeUser(admin2Id, "Admin Two", ["user", "admin"])],
    ]);
    const userRepo = {
        findById: async (id: string) => users.get(id) ?? null,
        findByIds: async (ids: string[]) => ids.map((i) => users.get(i)).filter((u): u is User => Boolean(u)),
    } as never;

    const entitlementSvc = {
        assertAdminEntitlement: async (uid: string) => {
            const u = users.get(uid);
            if (!u || !u.roles.includes("admin") || u.status !== "active") {
                throw new ForbiddenError("Admin entitlement required");
            }
            return { entitled: true, isGrandfatheredAdmin: true, adminSuspended: false, subscription: null };
        },
        evaluateEntitlement: async (u: User) => ({
            entitled: u.status === "active" && u.roles.includes("admin"),
            isGrandfatheredAdmin: true,
            adminSuspended: false,
            subscription: null,
        }),
    } as never;

    let failNotification = false;
    const emitted: Array<{ type: string; action?: DisciplinaryAction }> = [];
    const notifier: IComplaintNotificationService = {
        notifyComplaintSubmitted: async () => { emitted.push({ type: "submitted" }); },
        notifyInvestigationClaimed: async () => { emitted.push({ type: "claimed" }); },
        notifyMechanicResponseRequested: async () => { emitted.push({ type: "response_requested" }); },
        notifyMechanicResponseSubmitted: async () => { emitted.push({ type: "mechanic_responded" }); },
        notifyComplaintDismissed: async () => { emitted.push({ type: "dismissed" }); },
        notifyComplaintSubstantiatedAndDisciplinaryApplied: async (p) => {
            if (failNotification) throw new Error("Socket down");
            emitted.push({ type: "substantiated", action: p.disciplinaryAction });
        },
    };

    const txManager = makeTxManager(complaintRepo, appRepo);
    const noopRepo = { findById: async () => null, findLatestByEmergencyRequestId: async () => null, findLatestByBookingId: async () => null } as never;

    const claimUC = new ClaimComplaintInvestigationUseCase(complaintRepo, userRepo, appRepo, noopRepo, noopRepo, noopRepo, noopRepo, entitlementSvc, undefined, notifier);
    const reqRespUC = new RequestMechanicResponseUseCase(complaintRepo, userRepo, appRepo, noopRepo, noopRepo, noopRepo, noopRepo, entitlementSvc, undefined, notifier);
    const mechRespUC = new SubmitMechanicResponseUseCase(complaintRepo, undefined, notifier);
    const resolveUC = new ResolveComplaintUseCase(complaintRepo, userRepo, appRepo, noopRepo, noopRepo, noopRepo, noopRepo, entitlementSvc, txManager, undefined, notifier);
    const adminListUC = new GetAdminComplaintsUseCase(complaintRepo, userRepo);
    const adminDetailUC = new GetAdminComplaintDetailsUseCase(complaintRepo, userRepo, appRepo, noopRepo, noopRepo, noopRepo, noopRepo);
    const mechListUC = new GetMechanicComplaintsUseCase(complaintRepo);
    const mechDetailUC = new GetMechanicComplaintDetailsUseCase(complaintRepo);
    const mechStatusUC = new GetMechanicDisciplinaryStatusUseCase(appRepo, complaintRepo);

    const makeComplaint = async (serviceId = oid()) =>
        complaintRepo.create(
            Complaint.create({
                customerId,
                mechanicId,
                originalServiceId: serviceId,
                serviceType: "scheduled",
                category: "misconduct",
                description: "Customer complaint describing service failure in detail.",
                status: "pending",
                investigationHistory: [],
            })
        );

    // Dismissed complaint leaves violationCount = 0
    const cDismiss = await makeComplaint();
    await claimUC.execute(cDismiss.id!, admin1Id);
    // Second admin cannot claim while admin1 is active
    await assert.rejects(() => claimUC.execute(cDismiss.id!, admin2Id), ConflictError);
    // Request mechanic response, unrelated mechanic rejected, assigned mechanic responds
    await reqRespUC.execute(cDismiss.id!, admin1Id, { note: "Explain what happened" });
    await assert.rejects(() => mechRespUC.execute(oid(), cDismiss.id!, { response: "Not mine" }), ForbiddenError);
    await mechRespUC.execute(mechanicId, cDismiss.id!, { response: "Customer mistook normal diagnostic fee." });
    const dimissRes = await resolveUC.execute(cDismiss.id!, admin1Id, { decision: "dismissed", reason: "Pricing matched approved catalog." });
    assert.equal(dimissRes.committedViolationNumber, undefined);
    assert.equal((await appRepo.findByUserId(mechanicId))?.violationCount, 0);
    // Mechanic cannot respond after resolution; cannot resolve twice
    await assert.rejects(() => mechRespUC.execute(mechanicId, cDismiss.id!, { response: "Late note" }), ConflictError);
    await assert.rejects(() => resolveUC.execute(cDismiss.id!, admin1Id, { decision: "substantiated", reason: "Retry" }), ConflictError);

    // Audited takeover when assigned admin loses entitlement/status
    const cTakeover = await makeComplaint();
    await claimUC.execute(cTakeover.id!, admin1Id);
    users.set(admin1Id, makeUser(admin1Id, "Admin One", ["user", "admin"], "blocked"));
    const taken = await claimUC.execute(cTakeover.id!, admin2Id);
    assert.equal(taken.assignedAdminId, admin2Id);
    // 1st verified violation -> first_warning
    const v1 = await resolveUC.execute(cTakeover.id!, admin2Id, { decision: "substantiated", reason: "Verified violation #1" });
    assert.equal(v1.committedViolationNumber, 1);
    assert.equal(v1.committedAction, "first_warning");
    assert.equal(v1.mechanicOperationalStatus, "active");

    // Repeated complaint on SAME verified service incident blocked
    await assert.rejects(
        () => complaintRepo.create(Complaint.create({ customerId, mechanicId, originalServiceId: cTakeover.originalServiceId, serviceType: "scheduled", category: "misconduct", description: "Trying second strike on same incident", status: "pending" })),
        ConflictError
    );

    // 2nd verified violation -> final_warning
    const c2 = await makeComplaint();
    const v2 = await resolveUC.execute(c2.id!, admin2Id, { decision: "substantiated", reason: "Verified violation #2" });
    assert.equal(v2.committedViolationNumber, 2);
    assert.equal(v2.committedAction, "final_warning");
    assert.equal(v2.mechanicOperationalStatus, "active");

    // Concurrent verification of 3rd & 4th complaints -> one becomes suspension (30 days), the other permanent_ban!
    const c3 = await makeComplaint();
    const c4 = await makeComplaint();
    const [r3, r4] = await Promise.all([
        resolveUC.execute(c3.id!, admin2Id, { decision: "substantiated", reason: "Verified violation #3" }),
        resolveUC.execute(c4.id!, admin2Id, { decision: "substantiated", reason: "Verified violation #4" }),
    ]);
    const nums = [r3.committedViolationNumber, r4.committedViolationNumber].sort();
    const acts = [r3.committedAction, r4.committedAction].sort();
    assert.deepEqual(nums, [3, 4]);
    assert.deepEqual(acts, ["permanent_ban", "suspension"]);

    const finalApp = (await appRepo.findByUserId(mechanicId))!;
    assert.equal(finalApp.violationCount, 4);
    assert.equal(finalApp.operationalStatus, "banned");
    assert.ok(finalApp.suspendedAt && finalApp.suspendedUntil);
    assert.equal(finalApp.suspendedUntil.getTime() - finalApp.suspendedAt.getTime(), SUSPENSION_DURATION_MS);
    assert.equal(SUSPENSION_DURATION_DAYS, 30);

    // 5th complaint cannot downgrade permanent ban; notification failure never rolls back committed decision
    const c5 = await makeComplaint();
    failNotification = true;
    const v5 = await resolveUC.execute(c5.id!, admin2Id, { decision: "substantiated", reason: "Post-ban violation #5" });
    assert.equal(v5.committedAction, "permanent_ban");
    assert.equal(v5.mechanicOperationalStatus, "banned");

    // Banned mechanic still reads complaint history & status
    const mechStatus = await mechStatusUC.execute(mechanicId);
    assert.equal(mechStatus.effectiveOperationalStatus, "banned");
    assert.equal(mechStatus.violations.length, 5);
    assert.equal((await mechListUC.execute(mechanicId, { page: 1, limit: 10 })).items.length, 6);
    assert.equal((await mechDetailUC.execute(mechanicId, c2.id!)).id, c2.id);

    // Admin listing & recommended action preview check
    assert.equal((await adminListUC.execute({ page: 1, limit: 10 })).stats.substantiated, 5);
    const detailPreview = await adminDetailUC.execute(c2.id!);
    assert.equal(detailPreview.recommendedAction.action, "permanent_ban");

    // Suspension timestamp expiry test & legacy compatibility
    const t0 = new Date("2026-01-01T00:00:00.000Z");
    const appSuspended = makeMechanicApp(oid(), {
        operationalStatus: "suspended",
        violationCount: 3,
        suspendedAt: t0,
        suspendedUntil: MechanicDisciplinaryPolicyService.calculateSuspensionEnd(t0),
    });
    assert.equal(MechanicOperationalEligibilityService.isEligible(appSuspended, new Date("2026-01-15T00:00:00.000Z")), false);
    const afterExpiry = MechanicOperationalEligibilityService.evaluate(appSuspended, new Date("2026-02-05T00:00:00.000Z"));
    assert.equal(afterExpiry.eligibleForNewWork, true);
    assert.equal(afterExpiry.effectiveStatus, "active");
    assert.equal(afterExpiry.violationCount, 3); // Violation count preserved!

    // Malformed suspension (missing suspendedUntil) fails closed!
    const malformed = makeMechanicApp(oid(), { operationalStatus: "suspended", violationCount: 3 });
    assert.equal(MechanicOperationalEligibilityService.isEligible(malformed), false);

    // Normal profile update cannot reset disciplinary fields
    const afterProfileSave = await appRepo.update(finalApp.id!, makeMechanicApp(mechanicId, { operationalStatus: "active", violationCount: 0 }));
    assert.equal(afterProfileSave?.operationalStatus, "banned");
    assert.equal(afterProfileSave?.violationCount, 5);
});

test("Operational checks block suspended & banned mechanics across Emergency, Scheduled Discovery, Reservations, Legacy Booking, and New Payment Orders while preserving customer access & Super Admin isolation", async () => {
    const mechId = oid();
    const customerId = oid();
    const vehicleId = oid();
    const appRepo = new FakeMechanicAppAndDisciplinaryRepo();
    const tFuture = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    await appRepo.create(makeMechanicApp(mechId, {
        operationalStatus: "suspended",
        violationCount: 3,
        suspendedAt: new Date(),
        suspendedUntil: tFuture,
    }));

    // 1. UpdateMechanicAvailabilityUseCase blocks going online when suspended, allows going offline
    const availRepo = {
        findByMechanicId: async () => new MechanicAvailability(mechId, true, 9.9312, 76.2673, oid(), new Date()),
        updateAvailabilityStatus: async (mId: string, avail: boolean) => new MechanicAvailability(mId, avail, 9.9312, 76.2673),
        upsert: async () => { throw new Error("Must not upsert online for suspended mechanic"); },
    };
    const updateAvailUC = new UpdateMechanicAvailabilityUseCase(availRepo as never, appRepo);
    await assert.rejects(() => updateAvailUC.execute(mechId, true, 9.9312, 76.2673), ForbiddenError);
    const offlineState = await updateAvailUC.execute(mechId, false);
    assert.equal(offlineState.isAvailable, false);

    // 2. EmergencyEligibilityService & GetNearbyEmergencyRequestsUseCase & AcceptEmergencyRequestUseCase
    const userMech = makeUser(mechId, "Susp Mech", ["user", "mechanic"]);
    const userCust = makeUser(customerId, "Customer", ["user"]);
    const app = (await appRepo.findByUserId(mechId))!;
    const avail = new MechanicAvailability(mechId, true, 9.9312, 76.2673, oid(), new Date());

    const checkSusp = EmergencyEligibilityService.checkMechanicEligibility({
        availability: avail,
        user: userMech,
        application: app,
        vehicleType: "car",
        issueCategory: "battery",
        customerLatitude: 9.9312,
        customerLongitude: 76.2673,
    });
    assert.equal(checkSusp.eligible, false);
    assert.match(checkSusp.reason ?? "", /suspended/i);

    const emReqId = oid();
    const emReq = new EmergencyRequest(customerId, vehicleId, { latitude: 9.9312, longitude: 76.2673 }, "battery", "Battery dead", "Won't start", [], "searching", null, [], emReqId);
    const nearbyUC = new GetNearbyEmergencyRequestsUseCase(
        { findActiveAssignedMechanicIds: async () => new Set(), findNearbyPending: async () => [emReq] } as never,
        availRepo as never,
        { findById: async () => userMech } as never,
        appRepo,
        { findByIds: async () => [] } as never,
        { findAll: async () => [] } as never,
        { findInProgressMechanicIds: async () => new Set() } as never
    );
    await assert.rejects(() => nearbyUC.execute(mechId), ForbiddenError);

    const acceptUC = new AcceptEmergencyRequestUseCase(
        {
            findById: async () => emReq,
            findActiveAssignedMechanicIds: async () => new Set(),
            atomicAccept: async () => { throw new Error("Must not accept"); },
        } as never,
        { findById: async () => userMech } as never,
        appRepo,
        availRepo as never,
        { findById: async () => new Vehicle(customerId, "KL01AB1234", "car", "Hyundai", "i20", 2022, "petrol", "White", undefined, undefined, undefined, vehicleId) } as never,
        { findAll: async () => [] } as never,
        { findInProgressMechanicIds: async () => new Set() } as never
    );
    await assert.rejects(() => acceptUC.execute(emReqId, mechId), ForbiddenError);

    // 3. Scheduled Discovery, Reservation, Legacy Slot Booking & Payment Order block
    const futureDate = "2099-05-01";
    const schedule = new MechanicSchedule(
        mechId,
        ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => ({
            day: day as never,
            morning: true,
            afternoon: true,
        })),
        "09:00",
        "13:00",
        "14:00",
        "18:00",
        true
    );
    const fakeVehicleRepo = {
        findById: async () => new Vehicle(customerId, "KL01AB1234", "car", "Hyundai", "i20", 2022, "petrol", "White", undefined, undefined, undefined, vehicleId),
    };
    const fakeUserRepo = {
        findById: async (id: string) => (id === mechId ? userMech : id === customerId ? userCust : null),
        findByIds: async () => [userMech],
    };
    const fakeSchedRepo = {
        findByMechanicId: async () => schedule,
        findActiveByMechanicIds: async () => [schedule],
    };
    const fakeBookingRepo = {
        expireStaleReservations: async () => 0,
        findConflictingMechanicIds: async () => new Set(),
        findConflictingBooking: async () => null,
        findLatestCompletedScheduledByUserId: async () => null,
        findBlockingActiveScheduledByUserId: async () => null,
        acquireUserBookingSerializationLock: async () => undefined,
        create: async () => { throw new Error("Must not create reservation"); },
    };

    const discoverUC = new DiscoverAvailableMechanicsUseCase(
        fakeUserRepo as never,
        fakeVehicleRepo as never,
        appRepo,
        fakeSchedRepo as never,
        fakeBookingRepo as never,
        { findAll: async () => [new MechanicCategory({ id: oid(), name: "Electrical", slug: "electrical", subcategories: [], isActive: true })] } as never
    );
    const discoveryRes = await discoverUC.execute(customerId, {
        scheduledDate: futureDate,
        slot: "morning",
        vehicleId,
        serviceType: "Battery Jump-Start",
        latitude: 9.9312,
        longitude: 76.2673,
    });
    assert.equal(discoveryRes.mechanics.length, 0);

    const eligSvc = { assertEligible: async () => ({ eligible: true, isPremiumActive: false, reason: "ELIGIBLE" }) } as never;
    const noopTx = { execute: async <T>(fn: (tx: ITransactionContext) => Promise<T>) => fn({} as ITransactionContext) };

    const reserveUC = new CreateBookingReservationUseCase(
        fakeUserRepo as never,
        fakeVehicleRepo as never,
        appRepo,
        fakeSchedRepo as never,
        fakeBookingRepo as never,
        noopTx,
        eligSvc
    );
    await assert.rejects(
        () => reserveUC.execute(customerId, {
            mechanicId: mechId,
            vehicleId,
            serviceType: "Battery Jump-Start",
            serviceAddress: "MG Road",
            scheduledDate: futureDate,
            slot: "morning",
            latitude: 9.9312,
            longitude: 76.2673,
        }),
        ForbiddenError
    );

    const legacySlotUC = new CreateSlotBookingUseCase(
        fakeUserRepo as never,
        fakeVehicleRepo as never,
        appRepo,
        fakeSchedRepo as never,
        fakeBookingRepo as never,
        eligSvc,
        noopTx
    );
    await assert.rejects(
        () => legacySlotUC.execute(customerId, {
            mechanicId: mechId,
            vehicleId,
            serviceType: "Battery Jump-Start",
            serviceAddress: "MG Road",
            scheduledDate: new Date(`${futureDate}T00:00:00.000Z`),
            slot: "morning",
        }),
        ForbiddenError
    );

    const pendingBk = Booking.create({
        id: oid(),
        userId: customerId,
        vehicleId,
        mechanicId: mechId,
        bookingType: "scheduled",
        serviceType: "Battery Jump-Start",
        serviceAddress: "MG Road",
        scheduledDate: new Date("2099-05-01T00:00:00.000Z"),
        slot: "morning",
        bookingAmount: 800,
        status: "pending_payment",
        reservationExpiresAt: tFuture,
    });
    const orderUC = new CreatePaymentOrderUseCase(
        { findById: async () => pendingBk } as never,
        { findLatestByBookingId: async () => null } as never,
        { createOrder: async () => { throw new Error("Must not open new order for suspended mechanic"); }, getKeyId: () => "rzp_test" } as never,
        eligSvc,
        appRepo
    );
    await assert.rejects(() => orderUC.execute(customerId, { bookingId: pendingBk.id! }), ConflictError);

    // 4. Super Admin isolation check across routes
    const superAdminRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/superAdminRoutes.ts"),
        "utf8"
    );
    assert.doesNotMatch(superAdminRoutesSrc, /complaint|disciplinary/i);
    assert.equal(ComplaintValidator.validatePagination(2, 15).page, 2);
});
