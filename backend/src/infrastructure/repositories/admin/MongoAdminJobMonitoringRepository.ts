import { Types, type PipelineStage, type QueryFilter } from "mongoose";
import { BookingMapper } from "../../../application/mappers/BookingMapper.js";
import { EmergencyRequestMapper } from "../../../application/mappers/EmergencyRequestMapper.js";
import { EmergencyWorkflowMapper } from "../../../application/mappers/EmergencyWorkflowMapper.js";
import { PaymentMapper } from "../../../application/mappers/PaymentMapper.js";
import type {
    AdminEmergencyJobDetailRecord,
    AdminJobAttentionThresholds,
    AdminJobListCriteria,
    AdminJobListingRow,
    AdminJobOverviewStats,
    AdminScheduledJobDetailRecord,
    IAdminJobMonitoringRepository,
} from "../../../domain/repositories/admin/IAdminJobMonitoringRepository.js";
import type {
    EmergencyRequest,
    EmergencyRequestStatus,
} from "../../../domain/User/entities/EmergencyRequest.js";
import type {
    EmergencyEstimate,
    EmergencyInspection,
    EmergencyPayment,
    EmergencyRepair,
} from "../../../domain/User/entities/EmergencyWorkflow.js";
import type { Booking } from "../../../domain/User/entities/Booking.js";
import type { Payment } from "../../../domain/User/entities/Payment.js";
import type { PaymentAllocation } from "../../../domain/User/entities/PaymentAllocation.js";
import type { BookingStatus } from "../../../domain/User/Types/BookingTypes.js";
import { getIndiaDayRange } from "../../../shared/utils/timezone.js";
import {
    BookingModel,
    type IBookingDocument,
} from "../../databases/models/BookingModel.js";
import { EmergencyEstimateModel } from "../../databases/models/EmergencyEstimateModel.js";
import { EmergencyInspectionModel } from "../../databases/models/EmergencyInspectionModel.js";
import { EmergencyPaymentModel } from "../../databases/models/EmergencyPaymentModel.js";
import { EmergencyRepairModel } from "../../databases/models/EmergencyRepairModel.js";
import {
    EmergencyRequestModel,
    type IEmergencyRequestDocument,
} from "../../databases/models/EmergencyRequestModel.js";
import { EmergencyServiceReportModel } from "../../databases/models/EmergencyServiceReportModel.js";
import { PaymentAllocationModel } from "../../databases/models/PaymentAllocationModel.js";
import { PaymentModel } from "../../databases/models/PaymentModel.js";
import { UserModel } from "../../databases/models/UserModel.js";
import { VehicleModel } from "../../databases/models/VehicleModel.js";

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface UnifiedPagedEntry {
    _id: Types.ObjectId;
    jobType: "emergency" | "scheduled";
}

interface UnifiedFacetResult {
    totalCount: Array<{ count: number }>;
    paged: UnifiedPagedEntry[];
}

export class MongoAdminJobMonitoringRepository
    implements IAdminJobMonitoringRepository
{
    async getOverviewStats(
        thresholds: AdminJobAttentionThresholds
    ): Promise<AdminJobOverviewStats> {
        const todayStart = getIndiaDayRange(thresholds.now).startOfDay;

        const [
            emergencyBreakdownRaw,
            scheduledBreakdownRaw,
            emergencyAttentionCount,
            scheduledAttentionCount,
        ] = await Promise.all([
            EmergencyRequestModel.aggregate<{
                _id: EmergencyRequestStatus;
                count: number;
            }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
            BookingModel.aggregate<{ _id: BookingStatus; count: number }>([
                { $match: { bookingType: "scheduled" } },
                { $group: { _id: "$status", count: { $sum: 1 } } },
            ]),
            EmergencyRequestModel.countDocuments({
                status: { $in: ["pending", "searching"] },
                assignedMechanicId: null,
                createdAt: { $lte: thresholds.emergencyUnassignedBefore },
            }),
            BookingModel.countDocuments({
                bookingType: "scheduled",
                $or: [
                    {
                        status: "pending",
                        createdAt: { $lte: thresholds.scheduledDelayedBefore },
                    },
                    {
                        status: { $in: ["confirmed", "in_progress"] },
                        scheduledDate: { $lt: todayStart },
                    },
                ],
            }),
        ]);

        const emergencyStatusBreakdown: Record<EmergencyRequestStatus, number> = {
            pending: 0,
            searching: 0,
            assigned: 0,
            on_the_way: 0,
            arrived: 0,
            cancelled: 0,
            completed: 0,
        };
        for (const item of emergencyBreakdownRaw) {
            if (item._id in emergencyStatusBreakdown) {
                emergencyStatusBreakdown[item._id] = item.count;
            }
        }

        const scheduledStatusBreakdown: Partial<Record<BookingStatus, number>> = {};
        let scheduledJobs = 0;
        for (const item of scheduledBreakdownRaw) {
            scheduledStatusBreakdown[item._id] = item.count;
            scheduledJobs += item.count;
        }

        const emergencyJobs = Object.values(emergencyStatusBreakdown).reduce(
            (sum, val) => sum + val,
            0
        );

        const awaitingAssignmentJobs =
            emergencyStatusBreakdown.pending + emergencyStatusBreakdown.searching;

        const pendingJobs =
            (scheduledStatusBreakdown.pending ?? 0) +
            (scheduledStatusBreakdown.pending_payment ?? 0) +
            (scheduledStatusBreakdown.accepted ?? 0);

        const activeJobs =
            emergencyStatusBreakdown.assigned +
            emergencyStatusBreakdown.on_the_way +
            emergencyStatusBreakdown.arrived +
            (scheduledStatusBreakdown.confirmed ?? 0) +
            (scheduledStatusBreakdown.in_progress ?? 0);

        const completedJobs =
            emergencyStatusBreakdown.completed +
            (scheduledStatusBreakdown.completed ?? 0);

        const cancelledJobs =
            emergencyStatusBreakdown.cancelled +
            (scheduledStatusBreakdown.cancelled ?? 0) +
            (scheduledStatusBreakdown.rejected ?? 0) +
            (scheduledStatusBreakdown.expired ?? 0);

        return {
            totalJobs: emergencyJobs + scheduledJobs,
            emergencyJobs,
            scheduledJobs,
            pendingJobs,
            activeJobs,
            completedJobs,
            cancelledJobs,
            awaitingAssignmentJobs,
            attentionRequiredJobs:
                emergencyAttentionCount + scheduledAttentionCount,
            emergencyStatusBreakdown,
            scheduledStatusBreakdown,
        };
    }

    async findJobs(
        criteria: AdminJobListCriteria
    ): Promise<{ items: AdminJobListingRow[]; total: number }> {
        const includeEmergency = criteria.jobType !== "scheduled";
        const includeScheduled = criteria.jobType !== "emergency";

        const [searchMatches, emergencyPaymentFilter, scheduledPaymentFilter] =
            await Promise.all([
                criteria.search
                    ? this.resolveSearchFilterEntities(criteria.search)
                    : Promise.resolve(null),
                includeEmergency && criteria.paymentStatus
                    ? this.resolveEmergencyPaymentFilterIds(
                          criteria.paymentStatus
                      )
                    : Promise.resolve(null),
                includeScheduled && criteria.paymentStatus
                    ? this.resolveScheduledPaymentFilterIds(
                          criteria.paymentStatus
                      )
                    : Promise.resolve(null),
            ]);

        const emergencyMatch = this.buildEmergencyMatch(
            criteria,
            searchMatches,
            emergencyPaymentFilter
        );
        const bookingMatch = this.buildBookingMatch(
            criteria,
            searchMatches,
            scheduledPaymentFilter
        );

        let pagedEntries: UnifiedPagedEntry[] = [];
        let total = 0;

        if (criteria.jobType === "emergency") {
            const sortSpec: Record<string, 1 | -1> =
                criteria.sort === "oldest"
                    ? { createdAt: 1, _id: 1 }
                    : { createdAt: -1, _id: -1 };
            const skip = (criteria.page - 1) * criteria.limit;

            const [count, docs] = await Promise.all([
                EmergencyRequestModel.countDocuments(emergencyMatch),
                EmergencyRequestModel.find(emergencyMatch, { _id: 1 })
                    .sort(sortSpec)
                    .skip(skip)
                    .limit(criteria.limit)
                    .lean<{ _id: Types.ObjectId }[]>()
                    .exec(),
            ]);

            total = count;
            pagedEntries = docs.map((d) => ({
                _id: d._id,
                jobType: "emergency",
            }));
        } else if (criteria.jobType === "scheduled") {
            const sortSpec: Record<string, 1 | -1> =
                criteria.sort === "oldest"
                    ? { createdAt: 1, _id: 1 }
                    : criteria.sort === "scheduled"
                    ? { scheduledDate: -1, createdAt: -1, _id: -1 }
                    : { createdAt: -1, _id: -1 };
            const skip = (criteria.page - 1) * criteria.limit;

            const [count, docs] = await Promise.all([
                BookingModel.countDocuments(bookingMatch),
                BookingModel.find(bookingMatch, { _id: 1 })
                    .sort(sortSpec)
                    .skip(skip)
                    .limit(criteria.limit)
                    .lean<{ _id: Types.ObjectId }[]>()
                    .exec(),
            ]);

            total = count;
            pagedEntries = docs.map((d) => ({
                _id: d._id,
                jobType: "scheduled",
            }));
        } else {
            const skip = (criteria.page - 1) * criteria.limit;
            const sortStage: Record<string, 1 | -1> =
                criteria.sort === "oldest"
                    ? { createdAt: 1, _id: 1 }
                    : criteria.sort === "scheduled"
                    ? { sortDate: -1, createdAt: -1, _id: -1 }
                    : { createdAt: -1, _id: -1 };

            const pipeline: PipelineStage[] = [
                { $match: emergencyMatch },
                {
                    $project: {
                        _id: 1,
                        jobType: { $literal: "emergency" as const },
                        createdAt: 1,
                        sortDate: "$createdAt",
                    },
                },
                {
                    $unionWith: {
                        coll: BookingModel.collection.name,
                        pipeline: [
                            { $match: bookingMatch },
                            {
                                $project: {
                                    _id: 1,
                                    jobType: { $literal: "scheduled" as const },
                                    createdAt: {
                                        $ifNull: ["$createdAt", "$requestedAt"],
                                    },
                                    sortDate: {
                                        $ifNull: ["$scheduledDate", "$createdAt"],
                                    },
                                },
                            },
                        ],
                    },
                },
                { $sort: sortStage },
                {
                    $facet: {
                        totalCount: [{ $count: "count" }],
                        paged: [
                            { $skip: skip },
                            { $limit: criteria.limit },
                            { $project: { _id: 1, jobType: 1 } },
                        ],
                    },
                },
            ];

            const [facetResult] =
                await EmergencyRequestModel.aggregate<UnifiedFacetResult>(
                    pipeline
                ).exec();

            total = facetResult?.totalCount?.[0]?.count ?? 0;
            pagedEntries = facetResult?.paged ?? [];
        }

        if (pagedEntries.length === 0) {
            return { items: [], total };
        }

        const emergencyIds = pagedEntries
            .filter((entry) => entry.jobType === "emergency")
            .map((entry) => entry._id);
        const scheduledIds = pagedEntries
            .filter((entry) => entry.jobType === "scheduled")
            .map((entry) => entry._id);

        const [emergencyRowsMap, scheduledRowsMap] = await Promise.all([
            emergencyIds.length > 0
                ? this.loadEmergencyListingRows(emergencyIds)
                : Promise.resolve(new Map<string, AdminJobListingRow>()),
            scheduledIds.length > 0
                ? this.loadScheduledListingRows(scheduledIds)
                : Promise.resolve(new Map<string, AdminJobListingRow>()),
        ]);

        const items: AdminJobListingRow[] = [];
        for (const entry of pagedEntries) {
            const key = `${entry.jobType}:${entry._id.toString()}`;
            const row =
                entry.jobType === "emergency"
                    ? emergencyRowsMap.get(key)
                    : scheduledRowsMap.get(key);
            if (row) {
                items.push(row);
            }
        }

        return { items, total };
    }

    async findEmergencyJobById(
        requestId: string
    ): Promise<AdminEmergencyJobDetailRecord | null> {
        if (!Types.ObjectId.isValid(requestId)) {
            return null;
        }
        const requestObjectId = new Types.ObjectId(requestId);
        const requestDoc = await EmergencyRequestModel.findById(
            requestObjectId
        ).exec();
        if (!requestDoc) {
            return null;
        }

        const [
            inspectionDoc,
            estimateDocs,
            paymentDoc,
            repairDoc,
            serviceReportDoc,
        ] = await Promise.all([
            EmergencyInspectionModel.findOne({
                emergencyRequestId: requestObjectId,
            }).exec(),
            EmergencyEstimateModel.find({
                emergencyRequestId: requestObjectId,
            })
                .sort({ revision: -1 })
                .exec(),
            EmergencyPaymentModel.findOne({
                emergencyRequestId: requestObjectId,
            })
                .sort({ createdAt: -1 })
                .exec(),
            EmergencyRepairModel.findOne({
                emergencyRequestId: requestObjectId,
            }).exec(),
            EmergencyServiceReportModel.findOne({
                emergencyRequestId: requestObjectId,
            }).exec(),
        ]);

        return {
            jobType: "emergency",
            request: EmergencyRequestMapper.toDomain(requestDoc),
            inspection: inspectionDoc
                ? EmergencyWorkflowMapper.inspectionToDomain(inspectionDoc)
                : null,
            estimates: estimateDocs.map((doc) =>
                EmergencyWorkflowMapper.estimateToDomain(doc)
            ),
            payment: paymentDoc
                ? EmergencyWorkflowMapper.paymentToDomain(paymentDoc)
                : null,
            repair: repairDoc
                ? EmergencyWorkflowMapper.repairToDomain(repairDoc)
                : null,
            serviceReport: serviceReportDoc
                ? EmergencyWorkflowMapper.serviceReportToDomain(
                      serviceReportDoc
                  )
                : null,
        };
    }

    async findScheduledBookingById(
        bookingId: string
    ): Promise<AdminScheduledJobDetailRecord | null> {
        if (!Types.ObjectId.isValid(bookingId)) {
            return null;
        }
        const bookingObjectId = new Types.ObjectId(bookingId);
        const bookingDoc = await BookingModel.findOne({
            _id: bookingObjectId,
            bookingType: "scheduled",
        }).exec();

        if (!bookingDoc) {
            return null;
        }

        const [paymentDoc, allocationDoc] = await Promise.all([
            PaymentModel.findOne({ bookingId: bookingObjectId })
                .sort({ createdAt: -1 })
                .exec(),
            PaymentAllocationModel.findOne({
                bookingId: bookingObjectId,
            }).exec(),
        ]);

        return {
            jobType: "scheduled",
            booking: BookingMapper.toDomain(bookingDoc),
            payment: paymentDoc ? PaymentMapper.toDomain(paymentDoc) : null,
            allocation: allocationDoc
                ? PaymentMapper.allocationToDomain(allocationDoc)
                : null,
        };
    }

    private async loadEmergencyListingRows(
        ids: Types.ObjectId[]
    ): Promise<Map<string, AdminJobListingRow>> {
        const [
            requestDocs,
            estimateDocs,
            paymentDocs,
            inspectionDocs,
            repairDocs,
        ] = await Promise.all([
            EmergencyRequestModel.find({ _id: { $in: ids } }).exec(),
            EmergencyEstimateModel.find({ emergencyRequestId: { $in: ids } })
                .sort({ revision: -1 })
                .exec(),
            EmergencyPaymentModel.find({ emergencyRequestId: { $in: ids } })
                .sort({ createdAt: -1 })
                .exec(),
            EmergencyInspectionModel.find({
                emergencyRequestId: { $in: ids },
            }).exec(),
            EmergencyRepairModel.find({
                emergencyRequestId: { $in: ids },
            }).exec(),
        ]);

        const latestEstimateMap = new Map<string, EmergencyEstimate>();
        for (const doc of estimateDocs) {
            const key = doc.emergencyRequestId.toString();
            if (!latestEstimateMap.has(key)) {
                latestEstimateMap.set(
                    key,
                    EmergencyWorkflowMapper.estimateToDomain(doc)
                );
            }
        }

        const latestPaymentMap = new Map<string, EmergencyPayment>();
        for (const doc of paymentDocs) {
            const key = doc.emergencyRequestId.toString();
            if (!latestPaymentMap.has(key)) {
                latestPaymentMap.set(
                    key,
                    EmergencyWorkflowMapper.paymentToDomain(doc)
                );
            }
        }

        const inspectionMap = new Map<string, EmergencyInspection>();
        for (const doc of inspectionDocs) {
            inspectionMap.set(
                doc.emergencyRequestId.toString(),
                EmergencyWorkflowMapper.inspectionToDomain(doc)
            );
        }

        const repairMap = new Map<string, EmergencyRepair>();
        for (const doc of repairDocs) {
            repairMap.set(
                doc.emergencyRequestId.toString(),
                EmergencyWorkflowMapper.repairToDomain(doc)
            );
        }

        const result = new Map<string, AdminJobListingRow>();
        for (const doc of requestDocs) {
            const request: EmergencyRequest =
                EmergencyRequestMapper.toDomain(doc);
            const id = request.id ?? doc._id.toString();
            result.set(`emergency:${id}`, {
                jobType: "emergency",
                request,
                latestEstimate: latestEstimateMap.get(id) ?? null,
                latestPayment: latestPaymentMap.get(id) ?? null,
                inspection: inspectionMap.get(id) ?? null,
                repair: repairMap.get(id) ?? null,
            });
        }

        return result;
    }

    private async loadScheduledListingRows(
        ids: Types.ObjectId[]
    ): Promise<Map<string, AdminJobListingRow>> {
        const [bookingDocs, paymentDocs, allocationDocs] = await Promise.all([
            BookingModel.find({ _id: { $in: ids } }).exec(),
            PaymentModel.find({ bookingId: { $in: ids } })
                .sort({ createdAt: -1 })
                .exec(),
            PaymentAllocationModel.find({ bookingId: { $in: ids } }).exec(),
        ]);

        const latestPaymentMap = new Map<string, Payment>();
        for (const doc of paymentDocs) {
            const key = doc.bookingId.toString();
            if (!latestPaymentMap.has(key)) {
                latestPaymentMap.set(key, PaymentMapper.toDomain(doc));
            }
        }

        const allocationMap = new Map<string, PaymentAllocation>();
        for (const doc of allocationDocs) {
            allocationMap.set(
                doc.bookingId.toString(),
                PaymentMapper.allocationToDomain(doc)
            );
        }

        const result = new Map<string, AdminJobListingRow>();
        for (const doc of bookingDocs) {
            const booking: Booking = BookingMapper.toDomain(doc);
            const id = booking.id ?? doc._id.toString();
            result.set(`scheduled:${id}`, {
                jobType: "scheduled",
                booking,
                latestPayment: latestPaymentMap.get(id) ?? null,
                allocation: allocationMap.get(id) ?? null,
            });
        }

        return result;
    }

    private async resolveSearchFilterEntities(search: string): Promise<{
        rawSearch: string;
        userObjectIds: Types.ObjectId[];
        vehicleObjectIds: Types.ObjectId[];
    }> {
        const escaped = escapeRegex(search);
        const [users, vehicles] = await Promise.all([
            UserModel.find(
                {
                    $or: [
                        { fullName: { $regex: escaped, $options: "i" } },
                        { email: { $regex: escaped, $options: "i" } },
                        { phoneNumber: { $regex: escaped, $options: "i" } },
                    ],
                },
                { _id: 1 }
            )
                .limit(100)
                .lean<{ _id: Types.ObjectId }[]>()
                .exec(),
            VehicleModel.find(
                {
                    $or: [
                        {
                            registrationNumber: {
                                $regex: escaped,
                                $options: "i",
                            },
                        },
                        { brand: { $regex: escaped, $options: "i" } },
                        { model: { $regex: escaped, $options: "i" } },
                    ],
                },
                { _id: 1 }
            )
                .limit(100)
                .lean<{ _id: Types.ObjectId }[]>()
                .exec(),
        ]);

        return {
            rawSearch: search,
            userObjectIds: users.map((u) => u._id),
            vehicleObjectIds: vehicles.map((v) => v._id),
        };
    }

    private async resolveEmergencyPaymentFilterIds(
        paymentStatus: string
    ): Promise<{ mode: "include" | "exclude"; ids: Types.ObjectId[] }> {
        if (paymentStatus === "unpaid") {
            const matched = await EmergencyPaymentModel.aggregate<{
                _id: Types.ObjectId;
            }>([{ $group: { _id: "$emergencyRequestId" } }]).exec();
            return { mode: "exclude", ids: matched.map((item) => item._id) };
        }

        const matched = await EmergencyPaymentModel.aggregate<{
            _id: Types.ObjectId;
        }>([
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: "$emergencyRequestId",
                    status: { $first: "$status" },
                },
            },
            { $match: { status: paymentStatus } },
        ]).exec();

        return { mode: "include", ids: matched.map((item) => item._id) };
    }

    private async resolveScheduledPaymentFilterIds(
        paymentStatus: string
    ): Promise<{ mode: "include" | "exclude"; ids: Types.ObjectId[] }> {
        if (paymentStatus === "unpaid") {
            const matched = await PaymentModel.aggregate<{
                _id: Types.ObjectId;
            }>([{ $group: { _id: "$bookingId" } }]).exec();
            return { mode: "exclude", ids: matched.map((item) => item._id) };
        }

        const matched = await PaymentModel.aggregate<{
            _id: Types.ObjectId;
        }>([
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: "$bookingId",
                    status: { $first: "$status" },
                },
            },
            { $match: { status: paymentStatus } },
        ]).exec();

        return { mode: "include", ids: matched.map((item) => item._id) };
    }

    private buildEmergencyMatch(
        criteria: AdminJobListCriteria,
        searchMatches: {
            rawSearch: string;
            userObjectIds: Types.ObjectId[];
            vehicleObjectIds: Types.ObjectId[];
        } | null,
        paymentFilter: {
            mode: "include" | "exclude";
            ids: Types.ObjectId[];
        } | null
    ): QueryFilter<IEmergencyRequestDocument> {
        const andClauses: QueryFilter<IEmergencyRequestDocument>[] = [];

        if (criteria.emergencyStatuses !== undefined) {
            andClauses.push({
                status: { $in: criteria.emergencyStatuses },
            });
        }

        if (criteria.fromDate || criteria.toDate) {
            const createdAtRange: Record<string, Date> = {};
            if (criteria.fromDate) createdAtRange.$gte = criteria.fromDate;
            if (criteria.toDate) createdAtRange.$lt = criteria.toDate;
            andClauses.push({ createdAt: createdAtRange });
        }

        if (paymentFilter) {
            andClauses.push({
                _id:
                    paymentFilter.mode === "include"
                        ? { $in: paymentFilter.ids }
                        : { $nin: paymentFilter.ids },
            });
        }

        if (searchMatches) {
            const escaped = escapeRegex(searchMatches.rawSearch);
            const strippedRef = searchMatches.rawSearch.replace(/^em-/i, "");
            const idRegex =
                /^em-/i.test(searchMatches.rawSearch) && strippedRef.length > 0
                    ? escapeRegex(strippedRef)
                    : escaped;

            const orClauses: QueryFilter<IEmergencyRequestDocument>[] = [
                { issueTitle: { $regex: escaped, $options: "i" } },
                { issueDescription: { $regex: escaped, $options: "i" } },
                { "location.address": { $regex: escaped, $options: "i" } },
                { emergencyIssueCategory: { $regex: escaped, $options: "i" } },
                {
                    $expr: {
                        $regexMatch: {
                            input: { $toString: "$_id" },
                            regex: idRegex,
                            options: "i",
                        },
                    },
                },
            ];

            if (searchMatches.userObjectIds.length > 0) {
                orClauses.push({
                    userId: { $in: searchMatches.userObjectIds },
                });
                orClauses.push({
                    assignedMechanicId: { $in: searchMatches.userObjectIds },
                });
            }
            if (searchMatches.vehicleObjectIds.length > 0) {
                orClauses.push({
                    vehicleId: { $in: searchMatches.vehicleObjectIds },
                });
            }

            andClauses.push({ $or: orClauses });
        }

        if (andClauses.length === 0) return {};
        if (andClauses.length === 1) return andClauses[0]!;
        return { $and: andClauses };
    }

    private buildBookingMatch(
        criteria: AdminJobListCriteria,
        searchMatches: {
            rawSearch: string;
            userObjectIds: Types.ObjectId[];
            vehicleObjectIds: Types.ObjectId[];
        } | null,
        paymentFilter: {
            mode: "include" | "exclude";
            ids: Types.ObjectId[];
        } | null
    ): QueryFilter<IBookingDocument> {
        const andClauses: QueryFilter<IBookingDocument>[] = [
            { bookingType: "scheduled" },
        ];

        if (criteria.scheduledStatuses !== undefined) {
            andClauses.push({
                status: { $in: criteria.scheduledStatuses },
            });
        }

        if (criteria.fromDate || criteria.toDate) {
            const createdAtRange: Record<string, Date> = {};
            if (criteria.fromDate) createdAtRange.$gte = criteria.fromDate;
            if (criteria.toDate) createdAtRange.$lt = criteria.toDate;
            andClauses.push({ createdAt: createdAtRange });
        }

        if (paymentFilter) {
            andClauses.push({
                _id:
                    paymentFilter.mode === "include"
                        ? { $in: paymentFilter.ids }
                        : { $nin: paymentFilter.ids },
            });
        }

        if (searchMatches) {
            const escaped = escapeRegex(searchMatches.rawSearch);
            const strippedRef = searchMatches.rawSearch.replace(/^bk-/i, "");
            const idRegex =
                /^bk-/i.test(searchMatches.rawSearch) && strippedRef.length > 0
                    ? escapeRegex(strippedRef)
                    : escaped;

            const orClauses: QueryFilter<IBookingDocument>[] = [
                { serviceType: { $regex: escaped, $options: "i" } },
                { problemDescription: { $regex: escaped, $options: "i" } },
                { serviceAddress: { $regex: escaped, $options: "i" } },
                {
                    $expr: {
                        $regexMatch: {
                            input: { $toString: "$_id" },
                            regex: idRegex,
                            options: "i",
                        },
                    },
                },
            ];

            if (searchMatches.userObjectIds.length > 0) {
                orClauses.push({
                    userId: { $in: searchMatches.userObjectIds },
                });
                orClauses.push({
                    mechanicId: { $in: searchMatches.userObjectIds },
                });
            }
            if (searchMatches.vehicleObjectIds.length > 0) {
                orClauses.push({
                    vehicleId: { $in: searchMatches.vehicleObjectIds },
                });
            }

            andClauses.push({ $or: orClauses });
        }

        if (andClauses.length === 1) return andClauses[0]!;
        return { $and: andClauses };
    }
}
