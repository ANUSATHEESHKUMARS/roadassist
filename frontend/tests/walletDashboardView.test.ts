import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";

import type {
    WalletBalanceBucket,
    WalletBalanceSummary,
    WalletTransactionDirection,
    WalletTransactionItem,
    WalletTransactionStatus,
    WalletTransactionType,
} from "../src/types/wallet.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let React: typeof import("react");
let renderToStaticMarkup: typeof import("react-dom/server")["renderToStaticMarkup"];
let MemoryRouter: typeof import("react-router-dom")["MemoryRouter"];
let ToastProvider: typeof import("../src/components/ui/toast/ToastProvider.js")["ToastProvider"];
let WalletDashboardView: typeof import("../src/components/wallet/WalletDashboardView.js")["WalletDashboardView"];
let MechanicWalletPage: typeof import("../src/pages/mechanic/MechanicWalletPage.js")["MechanicWalletPage"];
let SuperAdminRevenuePage: typeof import("../src/pages/superAdmin/SuperAdminRevenuePage.js")["SuperAdminRevenuePage"];
let AdminCommissionPage: typeof import("../src/pages/admin/AdminCommissionPage.js")["AdminCommissionPage"];
let resolveTransactionTypeMeta: typeof import("../src/utils/walletTransactionMeta.js")["resolveTransactionTypeMeta"];
let resolveBalanceBucketMeta: typeof import("../src/utils/walletTransactionMeta.js")["resolveBalanceBucketMeta"];
let resolveTransactionStatusMeta: typeof import("../src/utils/walletTransactionMeta.js")["resolveTransactionStatusMeta"];
let resolveTransactionDirectionMeta: typeof import("../src/utils/walletTransactionMeta.js")["resolveTransactionDirectionMeta"];

test.before(async () => {
    (globalThis as Record<string, unknown>).window = {
        location: { href: "http://localhost:5173" },
    };

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: {
                "@": path.resolve(frontendRoot, "src"),
            },
        },
        server: { middlewareMode: true, watch: null, hmr: false },
        ssr: {
            external: [
                "react",
                "react-dom",
                "react-dom/server",
                "react-router-dom",
                "lucide-react",
            ],
        },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    React = (await import("react")).default;
    ({ renderToStaticMarkup } = await import("react-dom/server"));
    ({ MemoryRouter } = await import("react-router-dom"));
    ({ ToastProvider } = await vite.ssrLoadModule(
        "/src/components/ui/toast/ToastProvider.tsx"
    ));
    ({ WalletDashboardView } = await vite.ssrLoadModule(
        "/src/components/wallet/WalletDashboardView.tsx"
    ));
    ({ MechanicWalletPage } = await vite.ssrLoadModule(
        "/src/pages/mechanic/MechanicWalletPage.tsx"
    ));
    ({ SuperAdminRevenuePage } = await vite.ssrLoadModule(
        "/src/pages/superAdmin/SuperAdminRevenuePage.tsx"
    ));
    ({ AdminCommissionPage } = await vite.ssrLoadModule(
        "/src/pages/admin/AdminCommissionPage.tsx"
    ));
    ({
        resolveTransactionTypeMeta,
        resolveBalanceBucketMeta,
        resolveTransactionStatusMeta,
        resolveTransactionDirectionMeta,
    } = await vite.ssrLoadModule("/src/utils/walletTransactionMeta.ts"));
    assert.equal(typeof resolveTransactionTypeMeta, "function");
    assert.equal(typeof resolveBalanceBucketMeta, "function");
    assert.equal(typeof resolveTransactionStatusMeta, "function");
    assert.equal(typeof resolveTransactionDirectionMeta, "function");
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

const ALL_SUPPORTED_TYPES: WalletTransactionType[] = [
    "BOOKING_EARNING_PENDING",
    "BOOKING_EARNING_RELEASED",
    "EMERGENCY_EARNING_PENDING",
    "EMERGENCY_EARNING_RELEASED",
    "PLATFORM_REVENUE_CREDITED",
    "EMERGENCY_PLATFORM_REVENUE_CREDITED",
    "ADMIN_SUBSCRIPTION_REVENUE_CREDITED",
    "WITHDRAWAL_REQUESTED",
    "WITHDRAWAL_RESERVED",
    "WITHDRAWAL_APPROVED",
    "WITHDRAWAL_REJECTED",
    "PAYOUT_SUCCESS",
    "PAYOUT_FAILED",
    "REFUND_ADJUSTMENT",
    "REVERSAL_ADJUSTMENT",
];

const ALL_SUPPORTED_STATUSES: WalletTransactionStatus[] = ["posted", "reversed"];
const ALL_SUPPORTED_BUCKETS: WalletBalanceBucket[] = [
    "pending",
    "available",
    "reserved",
];
const ALL_SUPPORTED_DIRECTIONS: WalletTransactionDirection[] = [
    "credit",
    "debit",
];

function createSummary(
    overrides?: Partial<WalletBalanceSummary>
): WalletBalanceSummary {
    return {
        walletId: "wallet_1",
        ownerType: "user",
        ownerRole: "mechanic",
        ownerKey: "USER:6b090f7ebe6398143c3266af",
        currency: "INR",
        isWithdrawable: true,
        availableBalancePaise: 70000,
        availableBalanceInr: 700,
        pendingBalancePaise: 22590,
        pendingBalanceInr: 225.9,
        totalEarningsPaise: 92590,
        totalEarningsInr: 925.9,
        completedEarningsPaise: 70000,
        completedEarningsInr: 700,
        completedBookingsCount: 1,
        ...overrides,
    };
}

function createTx(
    overrides?: Partial<WalletTransactionItem>
): WalletTransactionItem {
    return {
        id: "tx_1",
        type: "BOOKING_EARNING_RELEASED",
        direction: "credit",
        balanceBucket: "available",
        amountPaise: 70000,
        amountInr: 700,
        currency: "INR",
        previousBalancePaise: 0,
        previousBalanceInr: 0,
        newBalancePaise: 70000,
        newBalanceInr: 700,
        status: "posted",
        referenceType: "payment_allocation",
        referenceId: "alloc_1",
        description: "Scheduled booking settlement released",
        createdAt: "2026-12-01T12:30:00.000Z",
        ...overrides,
    };
}

function noop() {
    // intentional no-op handler for SSR test props
}

test("Every supported transaction type, status, direction, and balance bucket resolves to valid display metadata", () => {
    for (const type of ALL_SUPPORTED_TYPES) {
        const meta = resolveTransactionTypeMeta(type);
        assert.ok(meta.label.trim().length > 0, `missing label for ${type}`);
        assert.ok(
            meta.badgeClassName.trim().length > 0,
            `missing badgeClassName for ${type}`
        );
        assert.notEqual(meta.label, "Unknown Event");
    }

    for (const status of ALL_SUPPORTED_STATUSES) {
        const meta = resolveTransactionStatusMeta(status);
        assert.ok(meta.label.trim().length > 0);
        assert.ok(meta.badgeClassName.trim().length > 0);
    }

    for (const bucket of ALL_SUPPORTED_BUCKETS) {
        const meta = resolveBalanceBucketMeta(bucket);
        assert.ok(meta.label.trim().length > 0);
        assert.ok(meta.badgeClassName.trim().length > 0);
    }

    for (const direction of ALL_SUPPORTED_DIRECTIONS) {
        const meta = resolveTransactionDirectionMeta(direction);
        assert.ok(meta.label.trim().length > 0);
        assert.ok(meta.textClassName.trim().length > 0);
        assert.ok(meta.sign === "+" || meta.sign === "-");
    }
});

test("Unknown or null/undefined transaction types, statuses, directions, and buckets safely return fallback metadata preserving raw info", () => {
    const unknownType = resolveTransactionTypeMeta(
        "EMERGENCY_ADJUSTMENT_FUTURE"
    );
    assert.equal(unknownType.label, "Emergency Adjustment Future");
    assert.ok(unknownType.badgeClassName.includes("border-border"));

    const nullType = resolveTransactionTypeMeta(null);
    assert.equal(nullType.label, "Unknown Event");
    assert.ok(nullType.badgeClassName.length > 0);

    const protoType = resolveTransactionTypeMeta("toString");
    assert.equal(protoType.label, "Tostring");
    assert.ok(protoType.badgeClassName.includes("border-border"));

    const unknownStatus = resolveTransactionStatusMeta("settled_manual");
    assert.equal(unknownStatus.label, "Settled Manual");
    assert.ok(unknownStatus.badgeClassName.length > 0);

    const unknownBucket = resolveBalanceBucketMeta("escrow_hold");
    assert.equal(unknownBucket.label, "Escrow Hold");
    assert.ok(unknownBucket.badgeClassName.length > 0);

    const unknownDirection = resolveTransactionDirectionMeta(undefined);
    assert.equal(unknownDirection.label, "Unknown");
    assert.equal(unknownDirection.sign, "");
    assert.equal(unknownDirection.isCredit, null);
});

test("WalletDashboardView renders Mechanic Wallet with empty, scheduled, emergency, mixed, unknown, and null optional fields cleanly", () => {
    const emptyHtml = renderToStaticMarkup(
        React.createElement(WalletDashboardView, {
            title: "My Wallet",
            subtitle: "Mechanic subtitle",
            summary: createSummary({
                availableBalanceInr: 0,
                pendingBalanceInr: 0,
                totalEarningsInr: 0,
                completedEarningsInr: 0,
                completedBookingsCount: 0,
            }),
            transactions: [],
            totalRecords: 0,
            currentPage: 1,
            pageSize: 10,
            totalPages: 1,
            filters: { type: "", direction: "", balanceBucket: "" },
            transactionTypeOptions: [
                { value: "BOOKING_EARNING_PENDING", label: "Pending Credit" },
                {
                    value: "BOOKING_EARNING_RELEASED",
                    label: "Booking Settlement",
                },
            ],
            loading: false,
            transactionsLoading: false,
            error: null,
            emptyMessage: "No wallet transactions recorded yet.",
            onRefresh: noop,
            onFilterChange: noop,
            onResetFilters: noop,
            onPageChange: noop,
            onPageSizeChange: noop,
        })
    );
    assert.ok(emptyHtml.includes("No wallet transactions recorded yet."));
    assert.ok(emptyHtml.includes("Available Balance"));
    assert.ok(emptyHtml.includes("Completed Booking Earnings"));

    const mixedTransactions: WalletTransactionItem[] = [
        createTx({
            id: "tx_sched",
            type: "BOOKING_EARNING_RELEASED",
            balanceBucket: "available",
            status: "posted",
            booking: {
                bookingId: "bk_1",
                bookingReference: "BK-101",
                serviceType: "General Service",
                status: "completed",
                slot: "morning",
                scheduledDate: "2026-12-01T00:00:00.000Z",
                completedAt: "2026-12-01T12:30:00.000Z",
            },
        }),
        createTx({
            id: "tx_em_pending",
            type: "EMERGENCY_EARNING_PENDING",
            direction: "credit",
            balanceBucket: "pending",
            amountPaise: 22590,
            amountInr: 225.9,
            previousBalancePaise: 0,
            previousBalanceInr: 0,
            newBalancePaise: 22590,
            newBalanceInr: 225.9,
            status: "posted",
            referenceType: "emergency_payment_allocation",
            referenceId: "6b1013be4dfb16528ada9333",
            description:
                "Emergency repair mechanic earning (90%) credited to pending balance",
        }),
        createTx({
            id: "tx_unknown_runtime",
            type: "NEW_PARTNER_BONUS" as WalletTransactionType,
            direction: "unexpected_dir" as WalletTransactionDirection,
            balanceBucket: "escrow" as WalletBalanceBucket,
            status: "pending_audit" as WalletTransactionStatus,
            referenceId: "",
            description: "",
            createdAt: undefined as unknown as string,
            booking: {
                bookingId: "bk_partial",
                bookingReference: "BK-102",
                serviceType: "",
                status: undefined as unknown as "completed",
                slot: "unknown_slot" as "morning",
                scheduledDate: undefined as unknown as string,
            },
        }),
    ];

    const mixedHtml = renderToStaticMarkup(
        React.createElement(WalletDashboardView, {
            title: "My Wallet",
            subtitle: "Mechanic subtitle",
            accountBadgeLabel: "USER:6b090f7ebe6398143c3266af",
            summary: createSummary(),
            transactions: mixedTransactions,
            totalRecords: 12,
            currentPage: 2,
            pageSize: 10,
            totalPages: 2,
            filters: { type: "BOOKING_EARNING_RELEASED" },
            transactionTypeOptions: [
                { value: "BOOKING_EARNING_PENDING", label: "Pending Credit" },
                {
                    value: "BOOKING_EARNING_RELEASED",
                    label: "Booking Settlement",
                },
            ],
            loading: false,
            transactionsLoading: false,
            error: null,
            onRefresh: noop,
            onFilterChange: noop,
            onResetFilters: noop,
            onPageChange: noop,
            onPageSizeChange: noop,
        })
    );

    assert.ok(mixedHtml.includes("BK-101"));
    assert.ok(mixedHtml.includes("Booking Settlement"));
    assert.ok(mixedHtml.includes("Emergency Pending Credit"));
    assert.ok(mixedHtml.includes("6b1013be4dfb16528ada9333"));
    assert.ok(mixedHtml.includes("New Partner Bonus"));
    assert.ok(mixedHtml.includes("Pending Audit"));
    assert.ok(mixedHtml.includes("Escrow"));
    assert.ok(mixedHtml.includes("Reset Filters"));
    assert.ok(mixedHtml.includes("700"));
    assert.ok(mixedHtml.includes("225.9"));
});

test("WalletDashboardView renders Super Admin Platform Revenue emergency pending credit without crashing", () => {
    const html = renderToStaticMarkup(
        React.createElement(WalletDashboardView, {
            title: "Platform Revenue",
            subtitle: "Platform revenue subtitle",
            accountBadgeLabel: "SYSTEM:PLATFORM_REVENUE",
            nonWithdrawableNotice:
                "Platform Revenue is an internal accounting revenue ledger (isWithdrawable: false) and is never eligible for withdrawals.",
            summary: createSummary({
                ownerType: "system",
                ownerRole: "platform_revenue",
                ownerKey: "SYSTEM:PLATFORM_REVENUE",
                isWithdrawable: false,
                availableBalancePaise: 0,
                availableBalanceInr: 0,
                pendingBalancePaise: 2510,
                pendingBalanceInr: 25.1,
                totalEarningsPaise: 2510,
                totalEarningsInr: 25.1,
                completedEarningsPaise: 0,
                completedEarningsInr: 0,
                completedBookingsCount: 0,
            }),
            transactions: [
                createTx({
                    id: "tx_sa_em",
                    type: "EMERGENCY_EARNING_PENDING",
                    direction: "credit",
                    balanceBucket: "pending",
                    amountPaise: 2510,
                    amountInr: 25.1,
                    previousBalancePaise: 0,
                    previousBalanceInr: 0,
                    newBalancePaise: 2510,
                    newBalanceInr: 25.1,
                    status: "posted",
                    referenceType: "emergency_payment_allocation",
                    referenceId: "6b1013be4dfb16528ada9333",
                    description:
                        "Emergency repair platform revenue (10%) credited to pending balance",
                }),
                createTx({
                    id: "tx_sa_sched",
                    type: "PLATFORM_REVENUE_CREDITED",
                    direction: "credit",
                    balanceBucket: "available",
                    amountPaise: 6000,
                    amountInr: 60,
                    previousBalancePaise: 0,
                    previousBalanceInr: 0,
                    newBalancePaise: 6000,
                    newBalanceInr: 60,
                    status: "posted",
                    referenceType: "payment_allocation",
                    referenceId: "alloc_sched_1",
                    description: "Platform revenue settled",
                }),
            ],
            totalRecords: 2,
            currentPage: 1,
            pageSize: 10,
            totalPages: 1,
            filters: {},
            transactionTypeOptions: [
                {
                    value: "BOOKING_EARNING_PENDING",
                    label: "Pending Platform Fee",
                },
                {
                    value: "PLATFORM_REVENUE_CREDITED",
                    label: "Settled Platform Revenue",
                },
            ],
            loading: false,
            transactionsLoading: false,
            error: null,
            onRefresh: noop,
            onFilterChange: noop,
            onResetFilters: noop,
            onPageChange: noop,
            onPageSizeChange: noop,
        })
    );

    assert.ok(html.includes("SYSTEM:PLATFORM_REVENUE"));
    assert.ok(html.includes("Non-Withdrawable"));
    assert.ok(html.includes("Emergency Pending Credit"));
    assert.ok(html.includes("Platform Revenue"));
    assert.ok(html.includes("25.1"));
    assert.ok(html.includes("6b1013be4dfb16528ada9333"));
});

test("MechanicWalletPage, SuperAdminRevenuePage, and AdminCommissionPage render cleanly inside Router & ToastProvider", () => {
    for (const Page of [
        MechanicWalletPage,
        SuperAdminRevenuePage,
        AdminCommissionPage,
    ]) {
        const html = renderToStaticMarkup(
            React.createElement(
                MemoryRouter,
                null,
                React.createElement(
                    ToastProvider,
                    null,
                    React.createElement(Page)
                )
            )
        );
        assert.ok(html.length > 0);
        assert.ok(html.includes("Loading wallet ledger..."));
    }
});
