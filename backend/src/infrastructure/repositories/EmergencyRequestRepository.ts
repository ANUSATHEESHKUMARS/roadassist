import { Types } from "mongoose";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";
import {
    IEmergencyRequestRepository,
    IUserEmergencyDashboardRepository,
} from "../../domain/repositories/IEmergencyRequestRepository.js";
import { EmergencyRequest, EmergencyRequestStatus } from "../../domain/User/entities/EmergencyRequest.js";
import { EmergencyRequestModel } from "../databases/models/EmergencyRequestModel.js";
import { EmergencyRequestMapper } from "../../application/mappers/EmergencyRequestMapper.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    ensureEmergencyGeospatialIndexesOnce,
    isMissingGeoIndexError,
} from "../databases/connections.js";

export class EmergencyRequestRepository
    implements IEmergencyRequestRepository, IUserEmergencyDashboardRepository {
    async create(request: EmergencyRequest): Promise<EmergencyRequest> {
        const document = await EmergencyRequestModel.create({
            userId: new Types.ObjectId(request.userId),
            vehicleId: new Types.ObjectId(request.vehicleId),

            location: {
                latitude: request.location.latitude,
                longitude: request.location.longitude,
                ...(request.location.address !== undefined && {
                    address: request.location.address
                }),
            },
            geoLocation: {
                type: "Point",
                coordinates: [request.location.longitude, request.location.latitude],
            },
            emergencyIssueCategory: request.emergencyIssueCategory,
            issueTitle: request.issueTitle,
            ...(request.issueDescription !== undefined && {
                issueDescription: request.issueDescription
            }),
            issueImages: request.issueImages,
            status: request.status,
            assignedMechanicId: request.assignedMechanicId
                ? new Types.ObjectId(request.assignedMechanicId) :
                null,
            rejectedByMechanicIds: []
        })

        return EmergencyRequestMapper.toDomain(document)
    }

    async findById(requestId: string): Promise<EmergencyRequest | null> {
        if (!Types.ObjectId.isValid(requestId)) {
            return null
        }
        const document = await EmergencyRequestModel.findById(requestId).exec();
        if (!document) {
            return null
        }
        return EmergencyRequestMapper.toDomain(document)
    }

    async findByUserId(userId: string): Promise<EmergencyRequest[]> {
        if (!Types.ObjectId.isValid(userId)) {
            return []
        }
        const documents = await EmergencyRequestModel.find({
            userId: new Types.ObjectId(userId)
        })
            .sort({ createdAt: -1 })
            .exec()

        return documents.map((doc) => EmergencyRequestMapper.toDomain(doc))
    }

    async countByUserIdAndStatuses(
        userId: string,
        statuses: EmergencyRequestStatus[]
    ): Promise<number> {
        if (!Types.ObjectId.isValid(userId) || statuses.length === 0) {
            return 0;
        }
        return EmergencyRequestModel.countDocuments({
            userId: new Types.ObjectId(userId),
            status: { $in: statuses },
        }).exec();
    }

    async findRecentActivityByUserId(
        userId: string,
        limit: number
    ): Promise<EmergencyRequest[]> {
        if (!Types.ObjectId.isValid(userId)) {
            return [];
        }
        const safeLimit = Math.max(1, Math.min(20, Math.trunc(limit)));
        const userObjectId = new Types.ObjectId(userId);
        const [createdDocs, completedDocs] = await Promise.all([
            EmergencyRequestModel.find({
                userId: userObjectId,
            })
                .sort({ createdAt: -1, _id: -1 })
                .limit(safeLimit)
                .exec(),
            EmergencyRequestModel.find({
                userId: userObjectId,
                status: "completed",
                completedAt: { $exists: true, $ne: null },
            })
                .sort({ completedAt: -1, _id: -1 })
                .limit(safeLimit)
                .exec(),
        ]);

        const seenIds = new Set<string>();
        const combined = [...createdDocs, ...completedDocs].filter((doc) => {
            const id = doc._id.toString();
            if (seenIds.has(id)) {
                return false;
            }
            seenIds.add(id);
            return true;
        });

        return combined.map((doc) => EmergencyRequestMapper.toDomain(doc));
    }

    async findActiveByUserId(
        userId: string
    ): Promise<EmergencyRequest | null> {

        if (!Types.ObjectId.isValid(userId)) {
            return null;
        }

        const document = await EmergencyRequestModel.findOne({
            userId: new Types.ObjectId(userId),
            status: {
                $in: [
                    "pending",
                    "searching",
                    "assigned",
                    "on_the_way",
                    "arrived"
                ]
            }
        })
            .sort({ createdAt: -1 })
            .exec();

        if (!document) {
            return null;
        }

        return EmergencyRequestMapper.toDomain(document);
    }


    async findNearbyPending(
        latitude: number,
        longitude: number,
        radiusKm: number,
        excludeMechanicId: string
    ): Promise<EmergencyRequest[]> {
        if (!Types.ObjectId.isValid(excludeMechanicId)) {
            throw new BadRequest(
                "Invalid mechanic ID for nearby emergency request search",
                "INVALID_MECHANIC_ID"
            );
        }

        if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180 ||
            !Number.isFinite(radiusKm) ||
            radiusKm <= 0
        ) {
            throw new BadRequest(
                "Valid coordinates and positive search radius are required",
                "INVALID_LOCATION_COORDINATES"
            );
        }

        const radiusInMeters = radiusKm * 1000;
        const mechanicObjectId = new Types.ObjectId(excludeMechanicId);

        const runNearbyQuery = () =>
            EmergencyRequestModel.find({
                status: {
                    $in: ["pending", "searching"],
                },
                geoLocation: {
                    $nearSphere: {
                        $geometry: {
                            type: "Point",
                            coordinates: [longitude, latitude],
                        },
                        $maxDistance: radiusInMeters,
                    },
                },
                userId: {
                    $ne: mechanicObjectId,
                },
                rejectedByMechanicIds: {
                    $ne: mechanicObjectId,
                },
                assignedMechanicId: null,
            })
                .limit(20)
                .exec();

        let documents;
        try {
            documents = await runNearbyQuery();
        } catch (error) {
            if (!isMissingGeoIndexError(error)) {
                throw error;
            }
            await ensureEmergencyGeospatialIndexesOnce();
            documents = await runNearbyQuery();
        }

        return documents.map((document) =>
            EmergencyRequestMapper.toDomain(document)
        );
    }

    async atomicAccept(
        requestId: string,
        mechanicId: string
    ): Promise<EmergencyRequest | null> {
        if (!Types.ObjectId.isValid(requestId)) {
            return null;
        }

        const document = await EmergencyRequestModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(requestId),
                status: { $in: ["pending", "searching"] },
                assignedMechanicId: null,
            },
            {
                $set: {
                    status: "assigned",
                    assignedMechanicId: new Types.ObjectId(mechanicId),
                    acceptedAt: new Date(),
                },
            },
            { new: true }
        ).exec();

        if (!document) {
            return null;
        }

        return EmergencyRequestMapper.toDomain(document);
    }

    async addRejection(
        requestId: string,
        mechanicId: string
    ): Promise<EmergencyRequest | null> {
        if (!Types.ObjectId.isValid(requestId)) {
            return null;
        }

        const document = await EmergencyRequestModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(requestId),
                status: { $in: ["pending", "searching"] },
                assignedMechanicId: null,
            },
            {
                $addToSet: {
                    rejectedByMechanicIds: new Types.ObjectId(mechanicId),
                },
            },
            { new: true }
        ).exec();

        if (!document) {
            return null;
        }

        return EmergencyRequestMapper.toDomain(document);
    }

    async findByIdPopulated(requestId: string): Promise<{
        request: EmergencyRequest;
        mechanicDetails: {
            fullName: string;
            email: string;
            phoneNumber: string;
        } | null;
    } | null> {
        if (!Types.ObjectId.isValid(requestId)) {
            return null;
        }

        const document = await EmergencyRequestModel.findById(requestId)
            .populate<{
                assignedMechanicId: {
                    _id: Types.ObjectId;
                    fullName: string;
                    email: string;
                    phoneNumber: string;
                } | null;
            }>("assignedMechanicId", "fullName email phoneNumber")
            .exec();

        if (!document) {
            return null;
        }

        const populatedMechanic = document.assignedMechanicId as unknown as {
            _id: Types.ObjectId;
            fullName: string;
            email: string;
            phoneNumber: string;
        } | null;

        const domainRequest = new EmergencyRequest(
            document.userId.toString(),
            document.vehicleId.toString(),
            {
                latitude: document.location.latitude,
                longitude: document.location.longitude,
                ...(document.location.address !== undefined && {
                    address: document.location.address,
                }),
            },
            document.emergencyIssueCategory,
            document.issueTitle,
            document.issueDescription,
            document.issueImages ?? [],
            document.status,
            populatedMechanic ? populatedMechanic._id.toString() : null,
            (document.rejectedByMechanicIds ?? []).map((id: Types.ObjectId) => id.toString()),
            document._id.toString(),
            document.createdAt,
            document.updatedAt,
            document.acceptedAt,
            document.travelStartedAt,
            document.arrivedAt,
            document.completedAt,
            document.cancelledAt,
            document.cancellationReason
        );

        const mechanicDetails = populatedMechanic
            ? {
                fullName: populatedMechanic.fullName,
                email: populatedMechanic.email,
                phoneNumber: populatedMechanic.phoneNumber,
            }
            : null;

        return { request: domainRequest, mechanicDetails };
    }


    async findByIdWithCustomerDetails(
        requestId: string
    ): Promise<{
        request: EmergencyRequest;
        customerDetails: {
            fullName: string;
            email: string;
            phoneNumber: string;
        } | null;
    } | null> {

        if (!Types.ObjectId.isValid(requestId)) {
            return null;
        }

        const document = await EmergencyRequestModel.findById(requestId)
            .populate<{
                userId: {
                    _id: Types.ObjectId;
                    fullName: string;
                    email: string;
                    phoneNumber: string;
                } | null;
            }>("userId", "fullName email phoneNumber")
            .exec();

        if (!document) {
            return null;
        }
        const populatedUser = document.userId;

        if (!populatedUser || typeof populatedUser !== "object") {
            return null;
        }

        const customerId = populatedUser._id.toString();

        const domainRequest = new EmergencyRequest(
            customerId,
            document.vehicleId.toString(),
            {
                latitude: document.location.latitude,
                longitude: document.location.longitude,
                ...(document.location.address !== undefined && {
                    address: document.location.address,
                }),
            },
            document.emergencyIssueCategory,
            document.issueTitle,
            document.issueDescription,
            document.issueImages ?? [],
            document.status,
            document.assignedMechanicId
                ? document.assignedMechanicId.toString()
                : null,
            (document.rejectedByMechanicIds ?? []).map(
                (id: Types.ObjectId) => id.toString()
            ),
            document._id.toString(),
            document.createdAt,
            document.updatedAt,
            document.acceptedAt,
            document.travelStartedAt,
            document.arrivedAt,
            document.completedAt,
            document.cancelledAt,
            document.cancellationReason
        );

        const customerDetails = {
            fullName: populatedUser.fullName,
            email: populatedUser.email,
            phoneNumber: populatedUser.phoneNumber,
        };

        return {
            request: domainRequest,
            customerDetails,
        };
    }

    async findByAssignedMechanicId(
        mechanicId: string
    ): Promise<EmergencyRequest[]> {

        if (!Types.ObjectId.isValid(mechanicId)) {
            return [];
        }

        const documents = await EmergencyRequestModel.find({
            assignedMechanicId: new Types.ObjectId(mechanicId),
            status: { $in: ["assigned", "on_the_way", "arrived", "completed"] }
        })
            .sort({ createdAt: -1 })
            .exec();

        return documents.map((doc) =>
            EmergencyRequestMapper.toDomain(doc)
        );
    }

    async findActiveAssignedMechanicIds(
        mechanicIds: string[],
        excludeRequestId?: string
    ): Promise<Set<string>> {
        const validMechanicIds = mechanicIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id));

        if (validMechanicIds.length === 0) {
            return new Set<string>();
        }

        const filter: Record<string, unknown> = {
            assignedMechanicId: { $in: validMechanicIds },
            status: { $in: ["assigned", "on_the_way", "arrived"] },
        };

        if (excludeRequestId && Types.ObjectId.isValid(excludeRequestId)) {
            filter._id = { $ne: new Types.ObjectId(excludeRequestId) };
        }

        const documents = await EmergencyRequestModel.find(filter, {
            assignedMechanicId: 1,
        }).exec();

        return new Set(
            documents
                .map((doc) => doc.assignedMechanicId?.toString())
                .filter((id): id is string => Boolean(id))
        );
    }

    async updateAssignedRequestStatus(
        requestId: string,
        mechanicId: string,
        currentStatus: EmergencyRequestStatus,
        newStatus: EmergencyRequestStatus,
        timestamps?: Partial<{
            acceptedAt: Date;
            travelStartedAt: Date;
            arrivedAt: Date;
            completedAt: Date;
        }>,
        transaction?: ITransactionContext
    ): Promise<EmergencyRequest | null> {

        if (
            !Types.ObjectId.isValid(requestId) ||
            !Types.ObjectId.isValid(mechanicId)
        ) {
            return null;
        }

        const session =
            transaction instanceof MongoTransactionContext
                ? transaction.session
                : undefined;

        const setFields: Record<string, unknown> = {
            status: newStatus,
            ...(timestamps?.acceptedAt ? { acceptedAt: timestamps.acceptedAt } : {}),
            ...(timestamps?.travelStartedAt
                ? { travelStartedAt: timestamps.travelStartedAt }
                : {}),
            ...(timestamps?.arrivedAt ? { arrivedAt: timestamps.arrivedAt } : {}),
            ...(timestamps?.completedAt ? { completedAt: timestamps.completedAt } : {}),
        };

        const document = await EmergencyRequestModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(requestId),
                assignedMechanicId: new Types.ObjectId(mechanicId),
                status: currentStatus
            },
            {
                $set: setFields
            },
            {
                new: true,
                runValidators: true,
                ...(session ? { session } : {}),
            }
        ).exec();

        if (!document) {
            return null;
        }

        return EmergencyRequestMapper.toDomain(document);
    }

    async cancelByCustomer(
        requestId: string,
        userId: string,
        reason?: string
    ): Promise<EmergencyRequest | null> {
        if (!Types.ObjectId.isValid(requestId) || !Types.ObjectId.isValid(userId)) {
            return null;
        }

        const now = new Date();
        const document = await EmergencyRequestModel.findOneAndUpdate(
            {
                _id: new Types.ObjectId(requestId),
                userId: new Types.ObjectId(userId),
                status: {
                    $in: ["pending", "searching", "assigned", "on_the_way", "arrived"],
                },
            },
            {
                $set: {
                    status: "cancelled",
                    cancelledAt: now,
                    ...(reason?.trim() ? { cancellationReason: reason.trim() } : {}),
                },
            },
            { new: true, runValidators: true }
        ).exec();

        return document ? EmergencyRequestMapper.toDomain(document) : null;
    }
}
