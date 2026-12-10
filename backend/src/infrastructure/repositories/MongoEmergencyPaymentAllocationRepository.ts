import { Types } from "mongoose";
import type {
    IEmergencyPaymentAllocationRepository,
    UpdateEmergencyAllocationSettlementStatusInput,
} from "../../domain/repositories/IEmergencyPaymentAllocationRepository.js";
import { EmergencyPaymentAllocation } from "../../domain/User/entities/EmergencyPaymentAllocation.js";
import { ConflictError } from "../../shared/errors/ConflitError.js";
import type { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";
import {
    EmergencyPaymentAllocationModel,
    type IEmergencyPaymentAllocationDocument,
} from "../databases/models/EmergencyPaymentAllocationModel.js";

function extractSession(transaction?: ITransactionContext) {
    return transaction instanceof MongoTransactionContext
        ? transaction.session
        : undefined;
}

function isDuplicateKeyError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === 11000
    );
}

function toDomain(
    doc: IEmergencyPaymentAllocationDocument
): EmergencyPaymentAllocation {
    return EmergencyPaymentAllocation.create({
        id: doc._id.toString(),
        emergencyPaymentId: doc.emergencyPaymentId.toString(),
        emergencyRequestId: doc.emergencyRequestId.toString(),
        estimateId: doc.estimateId.toString(),
        mechanicId: doc.mechanicId.toString(),
        totalAmountPaise: doc.totalAmountPaise,
        mechanicSharePaise: doc.mechanicSharePaise,
        platformSharePaise: doc.platformSharePaise,
        adminSharePaise: doc.adminSharePaise,
        currency: doc.currency,
        status: doc.status,
        settlementStatus: doc.settlementStatus,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        ...(doc.allocatedAt !== undefined
            ? { allocatedAt: doc.allocatedAt }
            : {}),
        ...(doc.settledAt !== undefined ? { settledAt: doc.settledAt } : {}),
    });
}

export class MongoEmergencyPaymentAllocationRepository
    implements IEmergencyPaymentAllocationRepository
{
    async create(
        allocation: EmergencyPaymentAllocation,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation> {
        const session = extractSession(transaction);
        try {
            const created = await EmergencyPaymentAllocationModel.create(
                [
                    {
                        emergencyPaymentId: new Types.ObjectId(
                            allocation.emergencyPaymentId
                        ),
                        emergencyRequestId: new Types.ObjectId(
                            allocation.emergencyRequestId
                        ),
                        estimateId: new Types.ObjectId(allocation.estimateId),
                        mechanicId: new Types.ObjectId(allocation.mechanicId),
                        totalAmountPaise: allocation.totalAmountPaise,
                        mechanicSharePaise: allocation.mechanicSharePaise,
                        platformSharePaise: allocation.platformSharePaise,
                        adminSharePaise: allocation.adminSharePaise,
                        currency: allocation.currency,
                        status: allocation.status,
                        settlementStatus: allocation.settlementStatus,
                        ...(allocation.allocatedAt !== undefined
                            ? { allocatedAt: allocation.allocatedAt }
                            : {}),
                        ...(allocation.settledAt !== undefined
                            ? { settledAt: allocation.settledAt }
                            : {}),
                    },
                ],
                session ? { session } : {}
            );
            return toDomain(created[0]!);
        } catch (error) {
            if (isDuplicateKeyError(error)) {
                throw new ConflictError(
                    "Emergency payment allocation already exists",
                    "DUPLICATE_EMERGENCY_ALLOCATION"
                );
            }
            throw error;
        }
    }

    async findById(
        allocationId: string,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null> {
        if (!Types.ObjectId.isValid(allocationId)) {
            return null;
        }
        const session = extractSession(transaction);
        const query = EmergencyPaymentAllocationModel.findById(
            new Types.ObjectId(allocationId)
        );
        if (session) {
            query.session(session);
        }
        const doc = await query.exec();
        return doc ? toDomain(doc) : null;
    }

    async findByEmergencyPaymentId(
        emergencyPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null> {
        if (!Types.ObjectId.isValid(emergencyPaymentId)) {
            return null;
        }
        const session = extractSession(transaction);
        const query = EmergencyPaymentAllocationModel.findOne({
            emergencyPaymentId: new Types.ObjectId(emergencyPaymentId),
        });
        if (session) {
            query.session(session);
        }
        const doc = await query.exec();
        return doc ? toDomain(doc) : null;
    }

    async findByEmergencyRequestId(
        emergencyRequestId: string,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null> {
        if (!Types.ObjectId.isValid(emergencyRequestId)) {
            return null;
        }
        const session = extractSession(transaction);
        const query = EmergencyPaymentAllocationModel.findOne({
            emergencyRequestId: new Types.ObjectId(emergencyRequestId),
        }).sort({ createdAt: -1 });
        if (session) {
            query.session(session);
        }
        const doc = await query.exec();
        return doc ? toDomain(doc) : null;
    }

    async updateSettlementStatus(
        input: UpdateEmergencyAllocationSettlementStatusInput,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null> {
        if (!Types.ObjectId.isValid(input.allocationId)) {
            return null;
        }
        const session = extractSession(transaction);
        const setPayload: Record<string, unknown> = {
            settlementStatus: input.settlementStatus,
        };
        if (input.settledAt !== undefined) {
            setPayload.settledAt = input.settledAt;
        }

        const doc = await EmergencyPaymentAllocationModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(input.allocationId),
                settlementStatus: { $in: input.expectedStatuses },
            },
            { $set: setPayload },
            {
                new: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        return doc ? toDomain(doc) : null;
    }
}
