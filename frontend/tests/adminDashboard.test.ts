import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

import type { AdminDashboardData } from "../src/types/admin/dashboard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let adminDashboardService: typeof import("../src/services/admin/adminDashboardService.js")["adminDashboardService"];
let attachAdminDashboardSocketListeners: typeof import("../src/hooks/useAdminDashboard.js")["attachAdminDashboardSocketListeners"];
let ADMIN_DASHBOARD_SOCKET_EVENTS: typeof import("../src/hooks/useAdminDashboard.js")["ADMIN_DASHBOARD_SOCKET_EVENTS"];
let AdminDashboardSummaryCards: typeof import("../src/components/admin/dashboard/AdminDashboardSummaryCards.js")["AdminDashboardSummaryCards"];
let AdminServiceActivityChart: typeof import("../src/components/admin/dashboard/AdminDashboardCharts.js")["AdminServiceActivityChart"];
let AdminMechanicStatusChart: typeof import("../src/components/admin/dashboard/AdminDashboardCharts.js")["AdminMechanicStatusChart"];
let AdminEarningsChart: typeof import("../src/components/admin/dashboard/AdminDashboardCharts.js")["AdminEarningsChart"];
let AdminOperationalPanels: typeof import("../src/components/admin/dashboard/AdminOperationalPanels.js")["AdminOperationalPanels"];
let AdminFinancialSubscriptionRow: typeof import("../src/components/admin/dashboard/AdminFinancialSubscriptionRow.js")["AdminFinancialSubscriptionRow"];
let AdminRecentActivityPanel: typeof import("../src/components/admin/dashboard/AdminRecentActivityPanel.js")["AdminRecentActivityPanel"];
let AdminSidebar: typeof import("../src/components/admin/layout/AdminSidebar.js")["AdminSidebar"];

test.before(async () => {
  const mem = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => mem.set(k, String(v)),
    removeItem: (k: string) => mem.delete(k),
    clear: () => mem.clear(),
  };
  (globalThis as Record<string, unknown>).localStorage = fakeStorage;
  (globalThis as Record<string, unknown>).window = {
    location: {
      origin: "http://localhost:5173",
      href: "http://localhost:5173/admin/dashboard",
    },
    localStorage: fakeStorage,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };

  vite = await createServer({
    root: frontendRoot,
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
    optimizeDeps: { noDiscovery: true },
    ssr: {
      external: [
        "react",
        "react-dom",
        "react-dom/server",
        "react-router-dom",
        "lucide-react",
        "zustand",
        "socket.io-client",
        "axios",
        "recharts",
      ],
    },
  });

  const [
    apiMod,
    svcMod,
    hookMod,
    summaryMod,
    chartsMod,
    opsMod,
    finMod,
    activityMod,
    sidebarMod,
  ] = await Promise.all([
    vite.ssrLoadModule("/src/services/apiClient.ts"),
    vite.ssrLoadModule("/src/services/admin/adminDashboardService.ts"),
    vite.ssrLoadModule("/src/hooks/useAdminDashboard.ts"),
    vite.ssrLoadModule("/src/components/admin/dashboard/AdminDashboardSummaryCards.tsx"),
    vite.ssrLoadModule("/src/components/admin/dashboard/AdminDashboardCharts.tsx"),
    vite.ssrLoadModule("/src/components/admin/dashboard/AdminOperationalPanels.tsx"),
    vite.ssrLoadModule("/src/components/admin/dashboard/AdminFinancialSubscriptionRow.tsx"),
    vite.ssrLoadModule("/src/components/admin/dashboard/AdminRecentActivityPanel.tsx"),
    vite.ssrLoadModule("/src/components/admin/layout/AdminSidebar.tsx"),
  ]);

  apiClient = apiMod.default;
  adminDashboardService = svcMod.adminDashboardService;
  attachAdminDashboardSocketListeners = hookMod.attachAdminDashboardSocketListeners;
  ADMIN_DASHBOARD_SOCKET_EVENTS = hookMod.ADMIN_DASHBOARD_SOCKET_EVENTS;
  AdminDashboardSummaryCards = summaryMod.AdminDashboardSummaryCards;
  AdminServiceActivityChart = chartsMod.AdminServiceActivityChart;
  AdminMechanicStatusChart = chartsMod.AdminMechanicStatusChart;
  AdminEarningsChart = chartsMod.AdminEarningsChart;
  AdminOperationalPanels = opsMod.AdminOperationalPanels;
  AdminFinancialSubscriptionRow = finMod.AdminFinancialSubscriptionRow;
  AdminRecentActivityPanel = activityMod.AdminRecentActivityPanel;
  AdminSidebar = sidebarMod.AdminSidebar;
});

test.after(async () => {
  if (vite) {
    await vite.close();
  }
});

function buildSampleData(): AdminDashboardData {
  return {
    summary: {
      totalCustomers: 120,
      activeCustomers: 114,
      approvedMechanics: 24,
      onlineMechanics: 9,
      activeEmergencies: 4,
      todaysScheduledBookings: 6,
      pendingApplications: 3,
      pendingComplaints: 2,
    },
    serviceActivity: [
      { monthKey: "2026-07", label: "Jul 2026", scheduledBookings: 10, emergencyRequests: 4 },
      { monthKey: "2026-08", label: "Aug 2026", scheduledBookings: 0, emergencyRequests: 0 },
      { monthKey: "2026-09", label: "Sep 2026", scheduledBookings: 14, emergencyRequests: 6 },
      { monthKey: "2026-10", label: "Oct 2026", scheduledBookings: 18, emergencyRequests: 8 },
      { monthKey: "2026-11", label: "Nov 2026", scheduledBookings: 12, emergencyRequests: 5 },
      { monthKey: "2026-12", label: "Dec 2026", scheduledBookings: 16, emergencyRequests: 7 },
    ],
    mechanicOverview: {
      approvedMechanics: 24,
      onlineAvailable: 9,
      offline: 8,
      busy: 4,
      suspended: 2,
      permanentlyBanned: 1,
      staleOnlineIgnoredCount: 1,
      locationFreshnessMinutes: 60,
      distribution: [
        { key: "onlineAvailable", label: "Online & Available", count: 9 },
        { key: "busy", label: "Busy on Service", count: 4 },
        { key: "offline", label: "Offline / Stale Location", count: 8 },
        { key: "suspended", label: "Suspended (30d)", count: 2 },
        { key: "permanentlyBanned", label: "Permanently Banned", count: 1 },
      ],
    },
    emergencyOverview: {
      total: 40,
      searching: 2,
      pending: 0,
      assigned: 1,
      onTheWay: 1,
      arrived: 0,
      completed: 33,
      cancelled: 3,
      active: 4,
      unassignedAttentionCount: 1,
      unassignedThresholdMinutes: 15,
      statusBreakdown: {
        pending: 0,
        searching: 2,
        assigned: 1,
        on_the_way: 1,
        arrived: 0,
        completed: 33,
        cancelled: 3,
      },
    },
    scheduledBookingOverview: {
      todayConfirmed: 6,
      upcomingConfirmed: 11,
      inProgress: 2,
      completed: 58,
      cancelled: 4,
      overdueAttentionCount: 1,
      statusBreakdown: { confirmed: 17, in_progress: 2, completed: 58, cancelled: 4 },
    },
    applicationOverview: {
      pending: 2,
      underReview: 1,
      changesRequested: 1,
      approved: 24,
      rejected: 4,
      totalSubmitted: 32,
    },
    complaintOverview: {
      total: 10,
      pending: 2,
      underReview: 1,
      awaitingMechanicResponse: 1,
      substantiated: 4,
      dismissed: 2,
      recentlyResolved: 6,
    },
    walletOverview: {
      ownerKey: "SYSTEM:ADMIN_POOL",
      currency: "INR",
      availableBalancePaise: 120000,
      pendingBalancePaise: 16000,
      totalServiceEarningsPaise: 240000,
      currentMonthEarningsPaise: 32000,
      emergencyCommissionPercent: 0,
    },
    earningsHistory: [
      { monthKey: "2026-07", label: "Jul 2026", scheduledCommissionPaise: 20000, emergencyCommissionPaise: 0, totalCommissionPaise: 20000 },
      { monthKey: "2026-08", label: "Aug 2026", scheduledCommissionPaise: 0, emergencyCommissionPaise: 0, totalCommissionPaise: 0 },
      { monthKey: "2026-09", label: "Sep 2026", scheduledCommissionPaise: 24000, emergencyCommissionPaise: 0, totalCommissionPaise: 24000 },
      { monthKey: "2026-10", label: "Oct 2026", scheduledCommissionPaise: 36000, emergencyCommissionPaise: 0, totalCommissionPaise: 36000 },
      { monthKey: "2026-11", label: "Nov 2026", scheduledCommissionPaise: 28000, emergencyCommissionPaise: 0, totalCommissionPaise: 28000 },
      { monthKey: "2026-12", label: "Dec 2026", scheduledCommissionPaise: 32000, emergencyCommissionPaise: 0, totalCommissionPaise: 32000 },
    ],
    subscriptionOverview: {
      status: "active",
      planName: "Global Admin Monthly",
      startsAt: "2026-12-01T00:00:00.000Z",
      expiresAt: "2026-12-31T00:00:00.000Z",
      remainingDays: 10,
      isGrandfatheredAdmin: false,
      adminSuspended: false,
      canAccessAdmin: true,
      canRenew: true,
    },
    recentActivity: [
      {
        id: "cmp:1",
        type: "customer_complaint",
        title: "Complaint CMP-1001",
        subtitle: "Ravi reported Karthik",
        statusLabel: "Pending",
        statusKey: "pending",
        occurredAt: "2026-12-21T10:00:00.000Z",
        navigationPath: "/admin/complaints",
      },
    ],
    requiresAttention: [
      {
        id: "open-complaints",
        title: "Complaints Awaiting Investigation",
        description: "2 pending · 1 under review",
        count: 4,
        severity: "high",
        actionLabel: "Open Complaints",
        navigationPath: "/admin/complaints",
        isMonitoringOnly: false,
      },
    ],
    generatedAt: "2026-12-21T10:05:00.000Z",
  };
}

test("adminDashboardService hits GET /admin/dashboard and unwraps data", async () => {
  const originalAdapter = apiClient.defaults.adapter;
  const sample = buildSampleData();
  const captured: InternalAxiosRequestConfig[] = [];

  apiClient.defaults.adapter = async (config) => {
    captured.push(config);
    return {
      data: { success: true, message: "ok", data: sample },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  };

  try {
    const res = await adminDashboardService.getDashboard();
    assert.equal(captured[0]?.method?.toUpperCase(), "GET");
    assert.equal(captured[0]?.url, "/admin/dashboard");
    assert.equal(res.summary.totalCustomers, 120);
  } finally {
    apiClient.defaults.adapter = originalAdapter;
  }
});

test("Admin Dashboard SSR renders cards, Recharts charts, empty zero-state, grandfathered & subscribed states, and navigation cleanly", () => {
  const sample = buildSampleData();

  const summaryHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(AdminDashboardSummaryCards, {
        summary: sample.summary,
        emergencyOverview: sample.emergencyOverview,
        scheduledBookingOverview: sample.scheduledBookingOverview,
        applicationOverview: sample.applicationOverview,
        complaintOverview: sample.complaintOverview,
      })
    )
  );
  assert.match(summaryHtml, /grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4/);
  assert.match(summaryHtml, /Total Customers/);
  assert.match(summaryHtml, /120/);
  assert.match(summaryHtml, /Pending Complaints/);
  assert.match(summaryHtml, /\/admin\/complaints/);

  const activityChartHtml = renderToStaticMarkup(
    React.createElement(AdminServiceActivityChart, {
      serviceActivity: sample.serviceActivity,
    })
  );
  assert.match(activityChartHtml, /Created Service Activity/);

  const mechanicChartHtml = renderToStaticMarkup(
    React.createElement(AdminMechanicStatusChart, {
      mechanicOverview: sample.mechanicOverview,
    })
  );
  assert.match(mechanicChartHtml, /Mechanic Status Mix/);
  assert.match(mechanicChartHtml, /Online &amp; Available/);
  assert.match(mechanicChartHtml, /1 mechanic\(s\) marked online/);

  // Zero-total mechanic status does NOT produce NaN%
  const zeroMechanicHtml = renderToStaticMarkup(
    React.createElement(AdminMechanicStatusChart, {
      mechanicOverview: {
        ...sample.mechanicOverview,
        approvedMechanics: 0,
        onlineAvailable: 0,
        offline: 0,
        busy: 0,
        suspended: 0,
        permanentlyBanned: 0,
        staleOnlineIgnoredCount: 0,
        distribution: sample.mechanicOverview.distribution.map((s) => ({
          ...s,
          count: 0,
        })),
      },
    })
  );
  assert.match(zeroMechanicHtml, /No approved mechanics found/);
  assert.doesNotMatch(zeroMechanicHtml, /NaN/);

  const earningsChartHtml = renderToStaticMarkup(
    React.createElement(AdminEarningsChart, {
      earningsHistory: sample.earningsHistory,
      currency: "INR",
    })
  );
  assert.match(earningsChartHtml, /Released Service Earnings/);

  const opsHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(AdminOperationalPanels, {
        emergencyOverview: sample.emergencyOverview,
        scheduledBookingOverview: sample.scheduledBookingOverview,
        applicationOverview: sample.applicationOverview,
        complaintOverview: sample.complaintOverview,
        requiresAttention: sample.requiresAttention,
      })
    )
  );
  assert.match(opsHtml, /Requires Attention/);
  assert.match(opsHtml, /Complaints Awaiting Investigation/);

  // Active subscription vs Grandfathered Admin display
  const activeFinHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(AdminFinancialSubscriptionRow, {
        walletOverview: sample.walletOverview,
        earningsHistory: sample.earningsHistory,
        subscriptionOverview: sample.subscriptionOverview,
      })
    )
  );
  assert.match(activeFinHtml, /SYSTEM:ADMIN_POOL/);
  assert.match(activeFinHtml, /Global Admin Monthly/);
  assert.match(activeFinHtml, /Renew subscription early/);

  const grandFinHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(AdminFinancialSubscriptionRow, {
        walletOverview: sample.walletOverview,
        earningsHistory: sample.earningsHistory,
        subscriptionOverview: {
          ...sample.subscriptionOverview,
          status: "grandfathered",
          isGrandfatheredAdmin: true,
          canRenew: false,
        },
      })
    )
  );
  assert.match(grandFinHtml, /Grandfathered Admin Access/);
  assert.doesNotMatch(grandFinHtml, /Renew subscription early/);

  const recentEmptyHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(AdminRecentActivityPanel, { activities: [] })
    )
  );
  assert.match(recentEmptyHtml, /No recent operational activity/);

  const sidebarHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/admin/dashboard"] },
      React.createElement(AdminSidebar, { isOpen: false, onClose: () => undefined })
    )
  );
  assert.match(sidebarHtml, /Dashboard/);
  assert.match(sidebarHtml, /\/admin\/dashboard/);

  const adminRoutesSrc = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AdminRoutes.tsx"),
    "utf8"
  );
  assert.ok(adminRoutesSrc.includes('path: "dashboard"'));
  assert.ok(adminRoutesSrc.includes("index: true"));
});

test("attachAdminDashboardSocketListeners subscribes to Admin monitoring events and detaches cleanly", () => {
  const registered = new Map<string, Set<(...args: unknown[]) => void>>();
  const fakeSocket = {
    on(event: string, listener: (...args: unknown[]) => void) {
      const set = registered.get(event) ?? new Set();
      set.add(listener);
      registered.set(event, set);
    },
    off(event: string, listener: (...args: unknown[]) => void) {
      registered.get(event)?.delete(listener);
    },
  };

  let updates = 0;
  let reconnects = 0;
  const detach = attachAdminDashboardSocketListeners(
    fakeSocket,
    () => {
      updates += 1;
    },
    () => {
      reconnects += 1;
    }
  );

  for (const evt of ADMIN_DASHBOARD_SOCKET_EVENTS) {
    for (const fn of registered.get(evt) ?? []) fn();
  }
  for (const fn of registered.get("connect") ?? []) fn();

  assert.equal(updates, ADMIN_DASHBOARD_SOCKET_EVENTS.length);
  assert.equal(reconnects, 1);

  detach();
  for (const evt of [...ADMIN_DASHBOARD_SOCKET_EVENTS, "connect"]) {
    assert.equal(registered.get(evt)?.size ?? 0, 0);
  }
});

