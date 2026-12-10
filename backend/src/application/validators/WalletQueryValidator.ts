import type {
    WalletBalanceBucket,
    WalletTransactionDirection,
    WalletTransactionType,
} from "../../domain/User/Types/WalletTypes.js";
import { BadRequest } from "../../shared/errors/BadRequestError.js";
import {
    getIndiaDateRangeForDayKeys,
    isValidDateKey,
    parseIndiaDateKeyToDate,
} from "../../shared/utils/timezone.js";
import type { WalletTransactionsQueryDto } from "../dtos/wallet/WalletDtos.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const ALLOWED_TRANSACTION_TYPES: ReadonlySet<WalletTransactionType> = new Set([
    "BOOKING_EARNING_PENDING",
    "BOOKING_EARNING_RELEASED",
    "PLATFORM_REVENUE_CREDITED",
    "REFUND_ADJUSTMENT",
    "REVERSAL_ADJUSTMENT",
]);

const ALLOWED_DIRECTIONS: ReadonlySet<WalletTransactionDirection> = new Set([
    "credit",
    "debit",
]);

const ALLOWED_BALANCE_BUCKETS: ReadonlySet<WalletBalanceBucket> = new Set([
    "pending",
    "available",
]);

export interface NormalizedWalletTransactionFilter {
    page: number;
    limit: number;
    type?: WalletTransactionType;
    direction?: WalletTransactionDirection;
    balanceBucket?: WalletBalanceBucket;
    fromDate?: Date;
    toDate?: Date;
}

function parsePositiveInt(
    raw: unknown,
    fieldLabel: string,
    defaultValue: number,
    maxValue?: number
): number {
    if (raw === undefined || raw === null || raw === "") {
        return defaultValue;
    }
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw new BadRequest(
            `${fieldLabel} must be a positive integer`,
            "INVALID_WALLET_QUERY"
        );
    }
    if (maxValue !== undefined && parsed > maxValue) {
        throw new BadRequest(
            `${fieldLabel} cannot exceed ${maxValue}`,
            "INVALID_WALLET_QUERY"
        );
    }
    return parsed;
}

function parseBoundaryDate(raw: string, bound: "from" | "to"): Date {
    const trimmed = raw.trim();
    if (isValidDateKey(trimmed)) {
        if (bound === "from") {
            return parseIndiaDateKeyToDate(trimmed);
        }
        return getIndiaDateRangeForDayKeys(trimmed, trimmed).endOfRange;
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
        throw new BadRequest(
            `Invalid ${bound === "from" ? "fromDate" : "toDate"} filter`,
            "INVALID_WALLET_QUERY"
        );
    }
    return parsed;
}

export class WalletQueryValidator {
    static parseRawQuery(raw: Record<string, unknown>): WalletTransactionsQueryDto {
        const query: WalletTransactionsQueryDto = {};

        if (raw.page !== undefined) {
            query.page = parsePositiveInt(raw.page, "page", DEFAULT_PAGE);
        }
        if (raw.limit !== undefined) {
            query.limit = parsePositiveInt(
                raw.limit,
                "limit",
                DEFAULT_LIMIT,
                MAX_LIMIT
            );
        }
        if (typeof raw.type === "string" && raw.type.trim() !== "") {
            query.type = raw.type.trim() as WalletTransactionType;
        }
        if (typeof raw.direction === "string" && raw.direction.trim() !== "") {
            query.direction = raw.direction.trim() as WalletTransactionDirection;
        }
        if (
            typeof raw.balanceBucket === "string" &&
            raw.balanceBucket.trim() !== ""
        ) {
            query.balanceBucket = raw.balanceBucket.trim() as WalletBalanceBucket;
        }
        if (typeof raw.fromDate === "string" && raw.fromDate.trim() !== "") {
            query.fromDate = raw.fromDate.trim();
        }
        if (typeof raw.toDate === "string" && raw.toDate.trim() !== "") {
            query.toDate = raw.toDate.trim();
        }

        return query;
    }

    static validateAndNormalize(
        query?: WalletTransactionsQueryDto
    ): NormalizedWalletTransactionFilter {
        const page = parsePositiveInt(query?.page, "page", DEFAULT_PAGE);
        const limit = parsePositiveInt(
            query?.limit,
            "limit",
            DEFAULT_LIMIT,
            MAX_LIMIT
        );

        let type: WalletTransactionType | undefined;
        if (query?.type !== undefined) {
            const normalizedType = String(query.type).trim() as WalletTransactionType;
            if (!ALLOWED_TRANSACTION_TYPES.has(normalizedType)) {
                throw new BadRequest(
                    `Unsupported transaction type filter '${String(query.type)}'`,
                    "INVALID_WALLET_QUERY"
                );
            }
            type = normalizedType;
        }

        let direction: WalletTransactionDirection | undefined;
        if (query?.direction !== undefined) {
            const normalizedDirection = String(query.direction)
                .trim()
                .toLowerCase() as WalletTransactionDirection;
            if (!ALLOWED_DIRECTIONS.has(normalizedDirection)) {
                throw new BadRequest(
                    `Invalid transaction direction filter '${String(query.direction)}'`,
                    "INVALID_WALLET_QUERY"
                );
            }
            direction = normalizedDirection;
        }

        let balanceBucket: WalletBalanceBucket | undefined;
        if (query?.balanceBucket !== undefined) {
            const normalizedBucket = String(query.balanceBucket)
                .trim()
                .toLowerCase() as WalletBalanceBucket;
            if (!ALLOWED_BALANCE_BUCKETS.has(normalizedBucket)) {
                throw new BadRequest(
                    `Unsupported balance bucket filter '${String(query.balanceBucket)}'`,
                    "INVALID_WALLET_QUERY"
                );
            }
            balanceBucket = normalizedBucket;
        }

        const fromDate =
            query?.fromDate !== undefined && query.fromDate.trim() !== ""
                ? parseBoundaryDate(query.fromDate, "from")
                : undefined;
        const toDate =
            query?.toDate !== undefined && query.toDate.trim() !== ""
                ? parseBoundaryDate(query.toDate, "to")
                : undefined;

        if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
            throw new BadRequest(
                "fromDate cannot be later than toDate",
                "INVALID_WALLET_QUERY"
            );
        }

        return {
            page,
            limit,
            ...(type !== undefined ? { type } : {}),
            ...(direction !== undefined ? { direction } : {}),
            ...(balanceBucket !== undefined ? { balanceBucket } : {}),
            ...(fromDate !== undefined ? { fromDate } : {}),
            ...(toDate !== undefined ? { toDate } : {}),
        };
    }
}

