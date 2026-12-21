import { MechanicApplicationMapper } from "../../application/mappers/MechanicApplicationMapper.js";
import { MechanicDisciplinaryPolicyService } from "../../application/services/MechanicDisciplinaryPolicyService.js";
import {
    IMechanicApplicationRepository,
    ServiceLocationUpdateData,
} from "../../domain/repositories/IMechanicApplicationRepository.js";
import type { IMechanicDisciplinaryRepository } from "../../domain/repositories/IMechanicDisciplinaryRepository.js";
import { MechanicApplication, MechanicApplicationStatus } from "../../domain/User/entities/MechanicApplication.js";
import { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { IMechanicApplicationDocument, MechanicApplicationModel } from "../databases/models/MechanicApplicationModel.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";
import { MongoBasRepository } from "./MongoBaseRepostory.js";
import { Types } from "mongoose";


export class MongoMechanicApplicaitonRepository
    extends MongoBasRepository<IMechanicApplicationDocument>
    implements IMechanicApplicationRepository, IMechanicDisciplinaryRepository {
    constructor() {
        super(MechanicApplicationModel);
    }
    async create(application: MechanicApplication): Promise<MechanicApplication> {
        const data = MechanicApplicationMapper.toPersistence(application)
        const document = await this.createDocument(data)
        return MechanicApplicationMapper.toDomain(document)
    }

    async findById(applicationId: string): Promise<MechanicApplication | null> {
        const document = await this.findByIdDocument(applicationId)
        if (!document) {
            return null
        }
        return MechanicApplicationMapper.toDomain(document)
    }
    async findByUserId(
        userId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicApplication | null> {
        if (!Types.ObjectId.isValid(userId)) {
            return null
        }
        const mongoTx = transaction as MongoTransactionContext | undefined;
        const document = await MechanicApplicationModel.findOne(
            {
                userId: new Types.ObjectId(userId),
            },
            null,
            mongoTx?.session ? { session: mongoTx.session } : undefined
        );
        if (!document) {
            return null
        }
        return MechanicApplicationMapper.toDomain(document)
    }

    async applyDisciplinaryViolationAtomic(params: {
        mechanicId: string;
        adminId: string;
        reason: string;
        now: Date;
        transaction?: ITransactionContext;
    }) {
        if (
            !Types.ObjectId.isValid(params.mechanicId) ||
            !Types.ObjectId.isValid(params.adminId)
        ) {
            return null;
        }

        const mongoTx = params.transaction as MongoTransactionContext | undefined;
        const sessionOpt = mongoTx?.session ? { session: mongoTx.session } : {};

        // Step 1: Atomically acquire document write lock and increment persisted violation count
        const incremented = await MechanicApplicationModel.findOneAndUpdate(
            {
                userId: new Types.ObjectId(params.mechanicId),
                status: "approved",
            },
            {
                $inc: { violationCount: 1 },
            },
            {
                new: true,
                ...sessionOpt,
            }
        );

        if (!incremented) {
            return null;
        }

        const committedCount =
            typeof incremented.violationCount === "number" &&
            Number.isFinite(incremented.violationCount)
                ? incremented.violationCount
                : 1;

        const evaluation =
            MechanicDisciplinaryPolicyService.evaluateForCommittedViolationCount(
                committedCount,
                {
                    ...(incremented.operationalStatus !== undefined
                        ? { operationalStatus: incremented.operationalStatus }
                        : {}),
                    ...(incremented.suspendedAt !== undefined
                        ? { suspendedAt: incremented.suspendedAt }
                        : {}),
                    ...(incremented.suspendedUntil !== undefined
                        ? { suspendedUntil: incremented.suspendedUntil }
                        : {}),
                    ...(incremented.bannedAt !== undefined
                        ? { bannedAt: incremented.bannedAt }
                        : {}),
                },
                params.now
            );

        const setFields: Record<string, unknown> = {
            operationalStatus: evaluation.nextOperationalStatus,
            disciplinaryReason: params.reason,
            disciplinaryUpdatedBy: new Types.ObjectId(params.adminId),
            disciplinaryUpdatedAt: params.now,
        };

        if (evaluation.suspensionStartedAt !== undefined) {
            setFields.suspendedAt = evaluation.suspensionStartedAt;
        }
        if (evaluation.suspensionEndsAt !== undefined) {
            setFields.suspendedUntil = evaluation.suspensionEndsAt;
        }
        if (evaluation.bannedAt !== undefined) {
            setFields.bannedAt = evaluation.bannedAt;
        }

        const updatedDoc = await MechanicApplicationModel.findOneAndUpdate(
            { _id: incremented._id },
            { $set: setFields },
            {
                new: true,
                ...sessionOpt,
            }
        );

        if (!updatedDoc) {
            return null;
        }

        return {
            application: MechanicApplicationMapper.toDomain(updatedDoc),
            evaluation,
        };
    }

   async update(
    applicationId: string,
    application: MechanicApplication,
    unsetFields: string[] = [],
    transaction?: ITransactionContext
): Promise<MechanicApplication | null> {

    if (!Types.ObjectId.isValid(applicationId)) {
        return null;
    }

    const data = MechanicApplicationMapper.toPersistence(application);

    const mongoTransaction =
        transaction as MongoTransactionContext | undefined;

    const document = await this.updateDocument(
        applicationId,
        data,
        unsetFields,
        mongoTransaction?.session
    );

    if (!document) {
        return null;
    }

    return MechanicApplicationMapper.toDomain(document);
}

    async updateServiceLocation(
        applicationId: string,
        data: ServiceLocationUpdateData,
        unsetFields: string[] = []
    ): Promise<MechanicApplication | null> {
        if (!Types.ObjectId.isValid(applicationId)) {
            return null;
        }

        const document = await this.updateDocument(
            applicationId,
            data,
            unsetFields
        );

        if (!document) {
            return null;
        }

        return MechanicApplicationMapper.toDomain(document);
    }
    async findByStatus(status: MechanicApplicationStatus): Promise<MechanicApplication[]> {
        const document = await MechanicApplicationModel.find({ status }).exec()

        return document.map((document) => MechanicApplicationMapper.toDomain(document))
    }

    async findByUserIds(userIds: string[]): Promise<MechanicApplication[]> {
        const objectIds = userIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        if (objectIds.length === 0) {
            return [];
        }

        const documents = await MechanicApplicationModel.find({
            userId: { $in: objectIds },
        }).exec();

        return documents.map((document) => MechanicApplicationMapper.toDomain(document));
    }
}



