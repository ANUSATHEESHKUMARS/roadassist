import { Types } from "mongoose";
import { ComplaintMapper } from "../../application/mappers/ComplaintMapper.js";
import type { Complaint } from "../../domain/complaint/Complaint.js";
import {
    OPEN_COMPLAINT_STATUSES,
    type ComplaintServiceType,
} from "../../domain/complaint/ComplaintTypes.js";
import type {
    AdminComplaintFilter,
    AdminComplaintStats,
    ClaimComplaintParams,
    ComplaintListPagination,
    CustomerComplaintFilter,
    IComplaintRepository,
    MechanicComplaintFilter,
    RequestMechanicResponseParams,
    ResolveComplaintPersistenceParams,
    SubmitMechanicResponseParams,
} from "../../domain/repositories/IComplaintRepository.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import {
    ComplaintModel,
} from "../databases/models/ComplaintModel.js";
import type { MongoTransactionContext } from "../databases/MongoTransactionContext.js";

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPagination(
    page: number,
    limit: number,
    total: number
): ComplaintListPagination {
    return {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
}

function getMongoErrorCode(error: unknown): number | undefined {
    if (typeof error !== "object" || error === null) {
        return undefined;
    }
    const rec = error as { code?: unknown; cause?: { code?: unknown } };
    if (typeof rec.code === "number") {
        return rec.code;
    }
    if (typeof rec.cause?.code === "number") {
        return rec.cause.code;
    }
    return undefined;
}

export class MongoComplaintRepository implements IComplaintRepository {
    async create(
        complaint: Complaint,
        transaction?: ITransactionContext
    ): Promise<Complaint> {
        const mongoTx = transaction as MongoTransactionContext | undefined;
        const persistence = ComplaintMapper.toPersistence(complaint);
        if (!persistence.complaintRef) {
            const tempId = new Types.ObjectId();
            persistence._id = tempId;
            persistence.complaintRef = `CMP-${tempId.toString().slice(-6).toUpperCase()}`;
        }

        try {
            const createdDocs = await ComplaintModel.create([persistence], {
                ...(mongoTx?.session ? { session: mongoTx.session } : {}),
            });
            const doc = createdDocs[0];
            if (!doc) {
                throw new Error("Failed to persist complaint record");
            }
            return ComplaintMapper.toDomain(doc);
        } catch (error: unknown) {
            if (getMongoErrorCode(error) === 11000) {
                throw new ConflictError(
                    "An active or verified complaint already exists for this service and mechanic",
                    "DUPLICATE_COMPLAINT"
                );
            }
            throw error;
        }
    }

    async findById(
        complaintId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint | null> {
        if (!Types.ObjectId.isValid(complaintId)) {
            return null;
        }
        const mongoTx = transaction as MongoTransactionContext | undefined;
        const doc = await ComplaintModel.findById(
            complaintId,
            null,
            mongoTx?.session ? { session: mongoTx.session } : undefined
        );
        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async findOpenByServiceAndMechanic(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(originalServiceId) ||
            !Types.ObjectId.isValid(mechanicId)
        ) {
            return null;
        }
        const mongoTx = transaction as MongoTransactionContext | undefined;
        const doc = await ComplaintModel.findOne(
            {
                serviceType,
                originalServiceId: new Types.ObjectId(originalServiceId),
                mechanicId: new Types.ObjectId(mechanicId),
                status: { $in: [...OPEN_COMPLAINT_STATUSES] },
            },
            null,
            mongoTx?.session ? { session: mongoTx.session } : undefined
        );
        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async findSubstantiatedByServiceAndMechanic(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(originalServiceId) ||
            !Types.ObjectId.isValid(mechanicId)
        ) {
            return null;
        }
        const mongoTx = transaction as MongoTransactionContext | undefined;
        const doc = await ComplaintModel.findOne(
            {
                serviceType,
                originalServiceId: new Types.ObjectId(originalServiceId),
                mechanicId: new Types.ObjectId(mechanicId),
                status: "substantiated",
            },
            null,
            mongoTx?.session ? { session: mongoTx.session } : undefined
        );
        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async findLatestByServiceAndCustomer(
        serviceType: ComplaintServiceType,
        originalServiceId: string,
        customerId: string
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(originalServiceId) ||
            !Types.ObjectId.isValid(customerId)
        ) {
            return null;
        }
        const doc = await ComplaintModel.findOne({
            serviceType,
            originalServiceId: new Types.ObjectId(originalServiceId),
            customerId: new Types.ObjectId(customerId),
        }).sort({ createdAt: -1 });
        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async findByCustomer(filter: CustomerComplaintFilter): Promise<{
        items: Complaint[];
        pagination: ComplaintListPagination;
    }> {
        if (!Types.ObjectId.isValid(filter.customerId)) {
            return {
                items: [],
                pagination: buildPagination(filter.page, filter.limit, 0),
            };
        }

        const query: Record<string, unknown> = {
            customerId: new Types.ObjectId(filter.customerId),
        };
        if (filter.status) {
            query.status = filter.status;
        }
        if (filter.serviceType) {
            query.serviceType = filter.serviceType;
        }

        const skip = (filter.page - 1) * filter.limit;
        const [docs, total] = await Promise.all([
            ComplaintModel.find(query)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(filter.limit),
            ComplaintModel.countDocuments(query),
        ]);

        return {
            items: docs.map((doc) => ComplaintMapper.toDomain(doc)),
            pagination: buildPagination(filter.page, filter.limit, total),
        };
    }

    async findByMechanic(filter: MechanicComplaintFilter): Promise<{
        items: Complaint[];
        pagination: ComplaintListPagination;
    }> {
        if (!Types.ObjectId.isValid(filter.mechanicId)) {
            return {
                items: [],
                pagination: buildPagination(filter.page, filter.limit, 0),
            };
        }

        const query: Record<string, unknown> = {
            mechanicId: new Types.ObjectId(filter.mechanicId),
        };
        if (filter.status) {
            query.status = filter.status;
        }

        const skip = (filter.page - 1) * filter.limit;
        const [docs, total] = await Promise.all([
            ComplaintModel.find(query)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(filter.limit),
            ComplaintModel.countDocuments(query),
        ]);

        return {
            items: docs.map((doc) => ComplaintMapper.toDomain(doc)),
            pagination: buildPagination(filter.page, filter.limit, total),
        };
    }

    async findVerifiedViolationsByMechanic(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<Complaint[]> {
        if (!Types.ObjectId.isValid(mechanicId)) {
            return [];
        }
        const mongoTx = transaction as MongoTransactionContext | undefined;
        const docs = await ComplaintModel.find(
            {
                mechanicId: new Types.ObjectId(mechanicId),
                status: "substantiated",
            },
            null,
            mongoTx?.session ? { session: mongoTx.session } : undefined
        ).sort({ violationNumber: -1, reviewedAt: -1, createdAt: -1 });

        return docs.map((doc) => ComplaintMapper.toDomain(doc));
    }

    async findForAdmin(filter: AdminComplaintFilter): Promise<{
        items: Complaint[];
        pagination: ComplaintListPagination;
    }> {
        const query: Record<string, unknown> = {};
        if (filter.status) {
            query.status = filter.status;
        }
        if (filter.category) {
            query.category = filter.category;
        }
        if (filter.serviceType) {
            query.serviceType = filter.serviceType;
        }
        if (filter.unassignedOnly) {
            query.assignedAdminId = { $exists: false };
        } else if (
            filter.assignedAdminId &&
            Types.ObjectId.isValid(filter.assignedAdminId)
        ) {
            query.assignedAdminId = new Types.ObjectId(filter.assignedAdminId);
        }
        if (filter.mechanicId && Types.ObjectId.isValid(filter.mechanicId)) {
            query.mechanicId = new Types.ObjectId(filter.mechanicId);
        }
        if (filter.fromDate || filter.toDate) {
            const createdAtFilter: { $gte?: Date; $lte?: Date } = {};
            if (filter.fromDate) createdAtFilter.$gte = filter.fromDate;
            if (filter.toDate) createdAtFilter.$lte = filter.toDate;
            query.createdAt = createdAtFilter;
        }
        if (filter.search?.trim()) {
            const safeRegex = new RegExp(escapeRegex(filter.search.trim()), "i");
            const orConditions: Record<string, unknown>[] = [
                { complaintRef: safeRegex },
                { description: safeRegex },
            ];
            if (Types.ObjectId.isValid(filter.search.trim())) {
                const oid = new Types.ObjectId(filter.search.trim());
                orConditions.push(
                    { _id: oid },
                    { originalServiceId: oid },
                    { customerId: oid },
                    { mechanicId: oid }
                );
            }
            query.$or = orConditions;
        }

        const skip = (filter.page - 1) * filter.limit;
        const [docs, total] = await Promise.all([
            ComplaintModel.find(query)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(filter.limit),
            ComplaintModel.countDocuments(query),
        ]);

        return {
            items: docs.map((doc) => ComplaintMapper.toDomain(doc)),
            pagination: buildPagination(filter.page, filter.limit, total),
        };
    }

    async getAdminStats(): Promise<AdminComplaintStats> {
        const rows = await ComplaintModel.aggregate<{
            _id: string;
            count: number;
        }>([
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                },
            },
        ]);

        const counts = new Map<string, number>();
        let total = 0;
        for (const row of rows) {
            counts.set(row._id, row.count);
            total += row.count;
        }

        return {
            total,
            pending: counts.get("pending") ?? 0,
            underReview: counts.get("under_review") ?? 0,
            awaitingMechanicResponse:
                counts.get("awaiting_mechanic_response") ?? 0,
            substantiated: counts.get("substantiated") ?? 0,
            dismissed: counts.get("dismissed") ?? 0,
        };
    }

    async claimForInvestigation(
        params: ClaimComplaintParams
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(params.complaintId) ||
            !Types.ObjectId.isValid(params.adminId)
        ) {
            return null;
        }

        const filter: Record<string, unknown> = {
            _id: new Types.ObjectId(params.complaintId),
        };

        if (params.expectedAssignedAdminId) {
            if (!Types.ObjectId.isValid(params.expectedAssignedAdminId)) {
                return null;
            }
            filter.assignedAdminId = new Types.ObjectId(
                params.expectedAssignedAdminId
            );
            filter.status = {
                $in: ["under_review", "awaiting_mechanic_response"],
            };
        } else {
            filter.status = "pending";
            filter.$or = [
                { assignedAdminId: { $exists: false } },
                { assignedAdminId: null },
            ];
        }

        const updatePayload: Record<string, unknown> = {
            $set: {
                assignedAdminId: new Types.ObjectId(params.adminId),
                ...(params.expectedAssignedAdminId
                    ? {}
                    : { status: "under_review", claimedAt: params.now }),
            },
            $push: {
                investigationHistory: {
                    action: params.auditEntry.action,
                    actorId: new Types.ObjectId(params.auditEntry.actorId),
                    actorRole: params.auditEntry.actorRole,
                    ...(params.auditEntry.note !== undefined
                        ? { note: params.auditEntry.note }
                        : {}),
                    timestamp: params.auditEntry.timestamp,
                },
            },
        };

        const doc = await ComplaintModel.findOneAndUpdate(
            filter,
            updatePayload,
            { new: true }
        );
        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async requestMechanicResponse(
        params: RequestMechanicResponseParams
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(params.complaintId) ||
            !Types.ObjectId.isValid(params.adminId)
        ) {
            return null;
        }

        const auditEntries = [
            ...(params.reassignmentAuditEntry
                ? [params.reassignmentAuditEntry]
                : []),
            params.auditEntry,
        ].map((entry) => ({
            action: entry.action,
            actorId: new Types.ObjectId(entry.actorId),
            actorRole: entry.actorRole,
            ...(entry.note !== undefined ? { note: entry.note } : {}),
            timestamp: entry.timestamp,
        }));

        const doc = await ComplaintModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.complaintId),
                status: { $in: ["pending", "under_review"] },
            },
            {
                $set: {
                    assignedAdminId: new Types.ObjectId(params.adminId),
                    status: "awaiting_mechanic_response",
                    responseRequestedAt: params.now,
                    responseRequestedBy: new Types.ObjectId(params.adminId),
                    ...(params.note !== undefined
                        ? { responseRequestNote: params.note }
                        : {}),
                },
                $push: {
                    investigationHistory: { $each: auditEntries },
                },
            },
            { new: true }
        );

        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async submitMechanicResponse(
        params: SubmitMechanicResponseParams
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(params.complaintId) ||
            !Types.ObjectId.isValid(params.mechanicId)
        ) {
            return null;
        }

        const doc = await ComplaintModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(params.complaintId),
                mechanicId: new Types.ObjectId(params.mechanicId),
                status: { $in: [...OPEN_COMPLAINT_STATUSES] },
            },
            {
                $set: {
                    mechanicResponse: params.responseText,
                    mechanicRespondedAt: params.now,
                    status: "under_review",
                },
                $push: {
                    ...(params.evidenceAttachments.length > 0
                        ? {
                              mechanicResponseEvidence: {
                                  $each: params.evidenceAttachments,
                              },
                          }
                        : {}),
                    investigationHistory: {
                        action: params.auditEntry.action,
                        actorId: new Types.ObjectId(params.auditEntry.actorId),
                        actorRole: params.auditEntry.actorRole,
                        ...(params.auditEntry.note !== undefined
                            ? { note: params.auditEntry.note }
                            : {}),
                        timestamp: params.auditEntry.timestamp,
                    },
                },
            },
            { new: true }
        );

        return doc ? ComplaintMapper.toDomain(doc) : null;
    }

    async resolveComplaintAtomic(
        params: ResolveComplaintPersistenceParams,
        transaction?: ITransactionContext
    ): Promise<Complaint | null> {
        if (
            !Types.ObjectId.isValid(params.complaintId) ||
            !Types.ObjectId.isValid(params.reviewingAdminId)
        ) {
            return null;
        }

        const mongoTx = transaction as MongoTransactionContext | undefined;

        const setFields: Record<string, unknown> = {
            status: params.decision,
            reviewingAdminId: new Types.ObjectId(params.reviewingAdminId),
            investigationDecisionReason: params.reason,
            reviewedAt: params.now,
        };

        if (params.disciplinaryAction !== undefined) {
            setFields.disciplinaryAction = params.disciplinaryAction;
        }
        if (params.violationNumber !== undefined) {
            setFields.violationNumber = params.violationNumber;
        }
        if (params.suspensionStartedAt !== undefined) {
            setFields.suspensionStartedAt = params.suspensionStartedAt;
        }
        if (params.suspensionEndsAt !== undefined) {
            setFields.suspensionEndsAt = params.suspensionEndsAt;
        }

        const serializedAudit = params.auditEntries.map((entry) => ({
            action: entry.action,
            actorId: new Types.ObjectId(entry.actorId),
            actorRole: entry.actorRole,
            ...(entry.note !== undefined ? { note: entry.note } : {}),
            timestamp: entry.timestamp,
        }));

        try {
            const doc = await ComplaintModel.findOneAndUpdate(
                {
                    _id: new Types.ObjectId(params.complaintId),
                    status: { $in: [...OPEN_COMPLAINT_STATUSES] },
                },
                {
                    $set: setFields,
                    $push: {
                        investigationHistory: { $each: serializedAudit },
                    },
                },
                {
                    new: true,
                    ...(mongoTx?.session ? { session: mongoTx.session } : {}),
                }
            );
            return doc ? ComplaintMapper.toDomain(doc) : null;
        } catch (error: unknown) {
            if (getMongoErrorCode(error) === 11000) {
                throw new ConflictError(
                    "A verified disciplinary violation has already been recorded for this incident",
                    "DUPLICATE_SUBSTANTIATED_INCIDENT"
                );
            }
            throw error;
        }
    }
}
