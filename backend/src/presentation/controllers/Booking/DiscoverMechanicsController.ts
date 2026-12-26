import { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import { IDiscoverAvailableMechanicsUseCase } from "../../../application/interfaces/booking/IScheduledBookingUseCases.ts";
import { ReviewValidator } from "../../../application/validators/ReviewValidator.ts";
import { BookingSlot } from "../../../domain/User/Types/BookingTypes.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";
import { CommonResponse } from "../../../shared/types/CommonResponse.ts";

function firstValue(value: unknown): unknown {
    return Array.isArray(value) ? value[0] : value;
}

function parseOptionalStrictNumber(raw: unknown): number | undefined {
    const val = firstValue(raw);
    if (val === undefined || val === "") {
        return undefined;
    }
    if (typeof val === "number") {
        return val;
    }
    if (typeof val === "string") {
        const trimmed = val.trim();
        return trimmed === "" ? undefined : Number(trimmed);
    }
    return Number.NaN;
}

export class DiscoverMechanicsController {
    constructor(
        private readonly discoverAvailableMechanicsUseCase: IDiscoverAvailableMechanicsUseCase
    ) {}

    discover = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const source = (
            req.method === "GET" ? req.query : (req.body ?? {})
        ) as Record<string, unknown>;

        const rawServiceMode = firstValue(source.serviceMode);
        const serviceMode =
            rawServiceMode === "mobile" || rawServiceMode === "workshop"
                ? rawServiceMode
                : undefined;

        const rawSortBy = firstValue(source.sortBy);
        const sortBy =
            rawSortBy !== undefined && rawSortBy !== ""
                ? ReviewValidator.validateDiscoverySortOption(rawSortBy)
                : undefined;

        const rawPage = parseOptionalStrictNumber(source.page);
        const rawLimit = parseOptionalStrictNumber(source.limit);
        const hasPaginationInput =
            rawPage !== undefined || rawLimit !== undefined;
        const validatedPagination = hasPaginationInput
            ? ReviewValidator.validateDiscoveryPagination(rawPage, rawLimit)
            : undefined;

        const result = await this.discoverAvailableMechanicsUseCase.execute(
            userId,
            {
                scheduledDate: String(firstValue(source.scheduledDate) ?? ""),
                slot: String(firstValue(source.slot) ?? "") as BookingSlot,
                vehicleId: String(firstValue(source.vehicleId) ?? ""),
                serviceType: String(firstValue(source.serviceType) ?? ""),
                latitude: Number(firstValue(source.latitude)),
                longitude: Number(firstValue(source.longitude)),
                ...(serviceMode !== undefined ? { serviceMode } : {}),
                ...(sortBy !== undefined ? { sortBy } : {}),
                ...(validatedPagination !== undefined
                    ? {
                          page: validatedPagination.page,
                          limit: validatedPagination.limit,
                      }
                    : {}),
            }
        );

        const response: CommonResponse<typeof result> = {
            success: true,
            message: "Available mechanics retrieved successfully",
            data: result,
        };

        res.status(HttpStatusCode.OK).json(response);
    };
}

