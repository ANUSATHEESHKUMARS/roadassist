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

import type { UserDashboardData } from "../src/types/user/dashboard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let useAuthStore: typeof import("../src/store/authStore.js")["useAuthStore"];
let userDashboardService: typeof import("../src/services/user/userDashboardService.js")["userDashboardService"];
let attachUserDashboardSocketListeners: typeof import("../src/hooks/useUserDashboard.js")["attachUserDashboardSocketListeners"];
let createCoalescedRefreshScheduler: typeof import("../src/hooks/useUserDashboard.js")["createCoalescedRefreshScheduler"];
let USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS: typeof import("../src/hooks/useUserDashboard.js")["USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS"];
let UserDashboardPage: typeof import("../src/pages/user/UserDashboardPage.js")["UserDashboardPage"];
let DashboardSkeleton: typeof import("../src/components/user/dashboard/DashboardSkeleton.js")["DashboardSkeleton"];
let DashboardWelcomeHeader: typeof import("../src/components/user/dashboard/DashboardWelcomeHeader.js")["DashboardWelcomeHeader"];
let DashboardKpiGrid: typeof import("../src/components/user/dashboard/DashboardKpiGrid.js")["DashboardKpiGrid"];
let DashboardQuickActions: typeof import("../src/components/user/dashboard/DashboardQuickActions.js")["DashboardQuickActions"];
let ActiveEmergencyBanner: typeof import("../src/components/user/dashboard/ActiveEmergencyBanner.js")["ActiveEmergencyBanner"];
let BookingsOverviewSection: typeof import("../src/components/user/dashboard/BookingsOverviewSection.js")["BookingsOverviewSection"];
let CompactVehiclesSection: typeof import("../src/components/user/dashboard/CompactVehiclesSection.js")["CompactVehiclesSection"];
let MonthlyExpenseChart: typeof import("../src/components/user/dashboard/MonthlyExpenseChart.js")["MonthlyExpenseChart"];
let buildExpenseChartData: typeof import("../src/components/user/dashboard/monthlyExpenseChartHelpers.js")["buildExpenseChartData"];
let formatCompactPaiseAxisTick: typeof import("../src/components/user/dashboard/monthlyExpenseChartHelpers.js")["formatCompactPaiseAxisTick"];
let formatTooltipMonthTitle: typeof import("../src/components/user/dashboard/monthlyExpenseChartHelpers.js")["formatTooltipMonthTitle"];
let MonthlyExpenseTooltip: typeof import("../src/components/user/dashboard/MonthlyExpenseTooltip.js")["MonthlyExpenseTooltip"];
let RecentActivitySection: typeof import("../src/components/user/dashboard/RecentActivitySection.js")["RecentActivitySection"];
let Sidebar: typeof import("../src/components/layout/user/Sidebar.js")["Sidebar"];
let LandingNavbar: typeof import("../src/components/landing/LandingNavbar.js")["LandingNavbar"];
let Breadcrumb: typeof import("../src/components/layout/user/Breadcrumb.js")["Breadcrumb"];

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
      href: "http://localhost:5173/user/dashboard",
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
    authStoreMod,
    svcMod,
    hookMod,
    pageMod,
    skelMod,
    headerMod,
    kpiMod,
    quickMod,
    bannerMod,
    bookingsMod,
    vehiclesMod,
    chartMod,
    chartHelpersMod,
    tooltipMod,
    activityMod,
    sidebarMod,
    landingNavMod,
    breadcrumbMod,
  ] = await Promise.all([
    vite.ssrLoadModule("/src/services/apiClient.ts"),
    vite.ssrLoadModule("/src/store/authStore.ts"),
    vite.ssrLoadModule("/src/services/user/userDashboardService.ts"),
    vite.ssrLoadModule("/src/hooks/useUserDashboard.ts"),
    vite.ssrLoadModule("/src/pages/user/UserDashboardPage.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/DashboardSkeleton.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/DashboardWelcomeHeader.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/DashboardKpiGrid.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/DashboardQuickActions.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/ActiveEmergencyBanner.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/BookingsOverviewSection.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/CompactVehiclesSection.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/MonthlyExpenseChart.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/monthlyExpenseChartHelpers.ts"),
    vite.ssrLoadModule("/src/components/user/dashboard/MonthlyExpenseTooltip.tsx"),
    vite.ssrLoadModule("/src/components/user/dashboard/RecentActivitySection.tsx"),
    vite.ssrLoadModule("/src/components/layout/user/Sidebar.tsx"),
    vite.ssrLoadModule("/src/components/landing/LandingNavbar.tsx"),
    vite.ssrLoadModule("/src/components/layout/user/Breadcrumb.tsx"),
  ]);

  apiClient = apiMod.default;
  ({ useAuthStore } = authStoreMod);
  ({ userDashboardService } = svcMod);
  ({
    attachUserDashboardSocketListeners,
    createCoalescedRefreshScheduler,
    USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS,
  } = hookMod);
  ({ UserDashboardPage } = pageMod);
  ({ DashboardSkeleton } = skelMod);
  ({ DashboardWelcomeHeader } = headerMod);
  ({ DashboardKpiGrid } = kpiMod);
  ({ DashboardQuickActions } = quickMod);
  ({ ActiveEmergencyBanner } = bannerMod);
  ({ BookingsOverviewSection } = bookingsMod);
  ({ CompactVehiclesSection } = vehiclesMod);
  ({ MonthlyExpenseChart } = chartMod);
  ({
    buildExpenseChartData,
    formatCompactPaiseAxisTick,
    formatTooltipMonthTitle,
  } = chartHelpersMod);
  ({ MonthlyExpenseTooltip } = tooltipMod);
  ({ RecentActivitySection } = activityMod);
  ({ Sidebar } = sidebarMod);
  ({ LandingNavbar } = landingNavMod);
  ({ Breadcrumb } = breadcrumbMod);
});

test.after(async () => {
  if (vite) await vite.close();
});

function buildSampleDashboardData(): UserDashboardData {
  return {
    summary: {
      totalVehicles: 2,
      activeScheduledBookings: 2,
      completedScheduledServices: 3,
      completedEmergencyServices: 1,
      totalCompletedServices: 4,
      settledExpensesPaise: 245050,
      currency: "INR",
    },
    activeEmergency: {
      requestId: "em_active_1",
      issueTitle: "Alternator Belt Snapped",
      issueCategory: "engine",
      status: "on_the_way",
      workflowStage: "on_the_way",
      requestedAt: "2026-12-17T05:00:00.000Z",
      vehicle: {
        vehicleId: "veh_1",
        brand: "Hyundai",
        model: "Creta",
        year: 2023,
        vehicleType: "car",
        fuelType: "petrol",
      },
      mechanic: {
        mechanicId: "mech_1",
        fullName: "Arjun Mechanic",
      },
      trackingPath: "/user/emergency-requests/em_active_1",
    },
    activeBookings: [
      {
        bookingId: "bk_overdue",
        serviceType: "Brake Pad Inspection",
        vehicle: {
          vehicleId: "veh_1",
          brand: "Hyundai",
          model: "Creta",
          year: 2023,
          vehicleType: "car",
          fuelType: "petrol",
        },
        mechanic: {
          mechanicId: "mech_1",
          fullName: "Arjun Mechanic",
        },
        scheduledDate: "2026-12-15T18:30:00.000Z",
        scheduledDateDayKey: "2026-12-16",
        slot: "morning",
        status: "confirmed",
        isOverdue: true,
        detailsPath: "/user/bookings/bk_overdue",
      },
    ],
    upcomingBookings: [
      {
        bookingId: "bk_upcoming",
        serviceType: "EV Battery Check",
        vehicle: {
          vehicleId: "veh_2",
          brand: "Tata",
          model: "Nexon EV",
          year: 2024,
          vehicleType: "ev",
          fuelType: "electric",
        },
        mechanic: {
          mechanicId: "mech_2",
          fullName: "Suresh EV Tech",
        },
        scheduledDate: "2026-12-18T18:30:00.000Z",
        scheduledDateDayKey: "2026-12-19",
        slot: "afternoon",
        status: "confirmed",
        detailsPath: "/user/bookings/bk_upcoming",
      },
    ],
    vehicles: [
      {
        vehicleId: "veh_1",
        brand: "Hyundai",
        model: "Creta",
        year: 2023,
        vehicleType: "car",
        fuelType: "petrol",
        vehicleImageUrl: "https://cdn.roadassist.test/creta.jpg",
      },
      {
        vehicleId: "veh_2",
        brand: "Tata",
        model: "Nexon EV",
        year: 2024,
        vehicleType: "ev",
        fuelType: "electric",
      },
    ],
    recentActivity: [
      {
        id: "scheduled_payment_paid:p1",
        type: "service_payment_succeeded",
        title: "Service payment succeeded",
        subtitle: "Brake Pad Inspection (Scheduled)",
        occurredAt: "2026-12-16T08:00:00.000Z",
        amountPaise: 80000,
        currency: "INR",
        navigationPath: "/user/bookings/bk_overdue",
      },
    ],
    monthlyExpenses: [
      { monthKey: "2026-07", label: "Jul 2026", settledExpensesPaise: 0, scheduledExpensesPaise: 0, emergencyExpensesPaise: 0 },
      { monthKey: "2026-08", label: "Aug 2026", settledExpensesPaise: 0, scheduledExpensesPaise: 0, emergencyExpensesPaise: 0 },
      { monthKey: "2026-09", label: "Sep 2026", settledExpensesPaise: 80000, scheduledExpensesPaise: 80000, emergencyExpensesPaise: 0 },
      { monthKey: "2026-10", label: "Oct 2026", settledExpensesPaise: 0, scheduledExpensesPaise: 0, emergencyExpensesPaise: 0 },
      { monthKey: "2026-11", label: "Nov 2026", settledExpensesPaise: 165050, scheduledExpensesPaise: 0, emergencyExpensesPaise: 165050 },
      { monthKey: "2026-12", label: "Dec 2026", settledExpensesPaise: 0, scheduledExpensesPaise: 0, emergencyExpensesPaise: 0 },
    ],
    paymentNotices: {
      pendingRefundCount: 1,
      pendingRefundPaise: 80000,
      reconciliationCount: 1,
    },
  };
}

test("userDashboardService calls GET /user/dashboard and unwraps data cleanly", async () => {
  const prevAdapter = apiClient.defaults.adapter;
  const sample = buildSampleDashboardData();
  const calls: Array<{ method?: string; url?: string }> = [];

  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    calls.push({ method: config.method, url: config.url });
    return {
      data: { success: true, data: sample },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  };

  try {
    const res = await userDashboardService.getDashboard();
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.method?.toLowerCase(), "get");
    assert.equal(calls[0]?.url, "/user/dashboard");
    assert.equal(res.summary.settledExpensesPaise, 245050);
    assert.equal(res.activeEmergency?.requestId, "em_active_1");
  } finally {
    apiClient.defaults.adapter = prevAdapter;
  }
});

test("SSR renders populated, skeleton, empty, and zero-expense User Dashboard sections accurately", () => {
  useAuthStore.setState({
    user: {
      userId: "u1",
      fullName: "Anu Driver",
      email: "anu@roadassist.test",
      roles: ["user"],
      activeRole: "user",
    },
    isAuthenticated: true,
    isSwitchingRole: false,
  });
  (useAuthStore as unknown as { getInitialState: () => unknown }).getInitialState =
    () => useAuthStore.getState();

  const sample = buildSampleDashboardData();

  const pageHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/dashboard"] },
      React.createElement(UserDashboardPage)
    )
  );
  assert.ok(pageHtml.includes("Welcome back,"));
  assert.ok(pageHtml.includes("Refresh"));
  assert.equal(useAuthStore.getState().user?.fullName, "Anu Driver");

  const headerHtml = renderToStaticMarkup(
    React.createElement(DashboardWelcomeHeader, {
      isRefreshing: false,
      onRefresh: () => undefined,
    })
  );
  assert.ok(headerHtml.includes("Welcome back,"));
  assert.ok(headerHtml.includes("Vehicle Assistance Portal"));

  const skeletonHtml = renderToStaticMarkup(React.createElement(DashboardSkeleton));
  assert.ok(skeletonHtml.includes('aria-label="Loading dashboard"'));

  const kpiHtml = renderToStaticMarkup(
    React.createElement(DashboardKpiGrid, {
      summary: sample.summary,
      paymentNotices: sample.paymentNotices,
    })
  );
  assert.ok(kpiHtml.includes("Settled Service Expenses"));
  assert.ok(kpiHtml.includes("₹2,450.50"));
  assert.ok(kpiHtml.includes("1 pending refund"));
  assert.ok(kpiHtml.includes("1 emergency payment"));

  const quickActionsActiveHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(DashboardQuickActions, {
        totalVehicles: 2,
        activeEmergency: sample.activeEmergency,
      })
    )
  );
  assert.ok(quickActionsActiveHtml.includes("Track Active Emergency"));
  assert.ok(quickActionsActiveHtml.includes("/user/emergency-requests/em_active_1"));

  const quickActionsEmptyHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(DashboardQuickActions, {
        totalVehicles: 0,
        activeEmergency: null,
      })
    )
  );
  assert.ok(quickActionsEmptyHtml.includes("Add your first vehicle"));
  assert.ok(quickActionsEmptyHtml.includes("/user/emergency"));
  assert.ok(quickActionsEmptyHtml.includes("/user/ai-assistant"));
  assert.ok(quickActionsEmptyHtml.includes("/user/book-service"));
  assert.ok(quickActionsEmptyHtml.includes("/user/vehicles/add"));

  const bannerHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(ActiveEmergencyBanner, {
        activeEmergency: sample.activeEmergency!,
      })
    )
  );
  assert.ok(bannerHtml.includes("Alternator Belt Snapped"));
  assert.ok(bannerHtml.includes("On the Way"));
  assert.ok(bannerHtml.includes("Arjun Mechanic"));
  assert.ok(bannerHtml.includes("View Live Tracking"));

  const bookingsHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(BookingsOverviewSection, {
        activeBookings: sample.activeBookings,
        upcomingBookings: sample.upcomingBookings,
      })
    )
  );
  assert.ok(bookingsHtml.includes("Brake Pad Inspection"));
  assert.ok(bookingsHtml.includes("Overdue"));
  assert.ok(bookingsHtml.includes("EV Battery Check"));
  assert.ok(bookingsHtml.includes("/user/bookings/bk_overdue"));
  assert.ok(bookingsHtml.includes("/user/bookings/bk_upcoming"));

  const vehiclesHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(CompactVehiclesSection, {
        vehicles: sample.vehicles,
        totalVehicles: 2,
      })
    )
  );
  assert.ok(vehiclesHtml.includes("Hyundai Creta"));
  assert.ok(vehiclesHtml.includes("Tata Nexon EV"));
  assert.ok(vehiclesHtml.includes("/user/vehicles/veh_1"));
  assert.equal(vehiclesHtml.includes("insuranceCertificate"), false);
  assert.equal(vehiclesHtml.includes("pucCertificate"), false);

  const zeroMonths = sample.monthlyExpenses.map((m) => ({
    ...m,
    settledExpensesPaise: 0,
    scheduledExpensesPaise: 0,
    emergencyExpensesPaise: 0,
  }));
  const zeroChartHtml = renderToStaticMarkup(
    React.createElement(MonthlyExpenseChart, {
      monthlyExpenses: zeroMonths,
      currency: "INR",
    })
  );
  assert.ok(zeroChartHtml.includes("Monthly Service Expenses"));
  assert.ok(zeroChartHtml.includes("No settled service payments recorded"));

  const emptyActivityHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(RecentActivitySection, { activities: [] })
    )
  );
  assert.ok(emptyActivityHtml.includes("No recent activity yet"));

  const activityHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(RecentActivitySection, {
        activities: sample.recentActivity,
      })
    )
  );
  assert.ok(activityHtml.includes("Service payment succeeded"));
  assert.ok(activityHtml.includes("₹800"));
});

test("Sidebar, Breadcrumb, LandingNavbar, and routing files target /user/dashboard with working logout", () => {
  const sidebarHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/dashboard"] },
      React.createElement(Sidebar, { isOpen: true, onClose: () => undefined })
    )
  );
  assert.ok(sidebarHtml.includes("Dashboard"));
  assert.ok(sidebarHtml.includes('href="/user/dashboard"'));
  assert.ok(sidebarHtml.includes('href="/user/vehicles"'));
  assert.ok(sidebarHtml.includes('href="/user/book-service"'));
  assert.ok(sidebarHtml.includes('href="/user/bookings"'));
  assert.ok(sidebarHtml.includes('href="/user/ai-assistant"'));
  assert.ok(sidebarHtml.includes("Logout"));

  const breadcrumbHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(Breadcrumb, {
        items: [{ label: "Dashboard", href: "/user/dashboard" }, { label: "Current" }],
      })
    )
  );
  assert.equal(breadcrumbHtml.includes("text-slate-"), false);
  assert.ok(breadcrumbHtml.includes("text-muted-foreground"));

  const navbarHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(LandingNavbar, {
        data: {
          brandName: "RoadAssist",
          links: [],
          loginButton: { label: "Login", href: "/login" },
          ctaButton: { label: "Register", href: "/register" },
        },
      })
    )
  );
  assert.ok(navbarHtml.includes("RoadAssist"));

  const landingNavSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/landing/LandingNavbar.tsx"),
    "utf8"
  );
  assert.ok(landingNavSrc.includes('to="/user/dashboard"'));
  assert.ok(landingNavSrc.includes("Go to Dashboard"));

  const userRoutesSrc = fs.readFileSync(
    path.join(frontendRoot, "src/routes/UserRoutes.tsx"),
    "utf8"
  );
  const appRoutesSrc = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRoutes.tsx"),
    "utf8"
  );
  const publicRoutesSrc = fs.readFileSync(
    path.join(frontendRoot, "src/routes/PublicRoutes.tsx"),
    "utf8"
  );
  const loginSrc = fs.readFileSync(
    path.join(frontendRoot, "src/pages/auth/Login.tsx"),
    "utf8"
  );
  const sidebarSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/layout/user/Sidebar.tsx"),
    "utf8"
  );

  assert.equal(appRoutesSrc.includes('Navigate to="/user/vehicles"'), false);
  assert.ok(userRoutesSrc.includes('Navigate to="/user/dashboard"'));
  assert.ok(userRoutesSrc.includes('path: "dashboard"'));
  assert.ok(publicRoutesSrc.includes('return "/user/dashboard"'));
  assert.ok(loginSrc.includes('return "/user/dashboard"'));
  assert.ok(sidebarSrc.includes("handleLogout"));
});

test("Dashboard socket helper registers exact events, coalesces bursts, preserves sibling listeners, and cleans up cleanly", async () => {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  let disconnected = false;

  const fakeSocket = {
    on(event: string, fn: (...args: unknown[]) => void) {
      const set = listeners.get(event) ?? new Set();
      set.add(fn);
      listeners.set(event, set);
    },
    off(event: string, fn: (...args: unknown[]) => void) {
      listeners.get(event)?.delete(fn);
    },
    disconnect() {
      disconnected = true;
    },
  };

  // Sibling listener must survive dashboard detach
  const siblingListener = () => undefined;
  fakeSocket.on("emergency_status_updated", siblingListener);

  let emergencyRefreshes = 0;
  let reconnectRefreshes = 0;
  const scheduler = createCoalescedRefreshScheduler(() => {
    emergencyRefreshes += 1;
  }, 15);

  const detach = attachUserDashboardSocketListeners(
    fakeSocket,
    scheduler.schedule,
    () => {
      reconnectRefreshes += 1;
    }
  );

  // Trigger burst of multiple emergency events -> coalesced into 1 refresh
  for (const eventName of USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS) {
    assert.ok((listeners.get(eventName)?.size ?? 0) >= 1, `Missing listener for ${eventName}`);
    for (const fn of listeners.get(eventName) ?? []) {
      fn({});
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(emergencyRefreshes, 1);

  // Socket reconnect event triggers reconnect callback
  for (const fn of listeners.get("connect") ?? []) {
    fn();
  }
  assert.equal(reconnectRefreshes, 1);

  // Detach removes only dashboard listeners and never calls disconnect
  detach();
  scheduler.cancel();
  assert.equal(disconnected, false);
  assert.equal(listeners.get("emergency_status_updated")?.size, 1);
  assert.ok(listeners.get("emergency_status_updated")?.has(siblingListener));
  assert.equal(listeners.get("connect")?.size ?? 0, 0);
});

test("Recharts MonthlyExpenseChart maps six-month integer paise, dark tooltip, summary totals, empty, and large values accurately", () => {
  const sample = buildSampleDashboardData();
  const { chartData, summary } = buildExpenseChartData(sample.monthlyExpenses);

  assert.equal(chartData.length, 6);
  assert.deepEqual(
    chartData.map((d) => d.monthKey),
    ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
  );
  assert.equal(chartData[2]?.scheduledExpensesPaise, 80000);
  assert.equal(chartData[4]?.emergencyExpensesPaise, 165050);
  assert.equal(summary.scheduledPaise, 80000);
  assert.equal(summary.emergencyPaise, 165050);
  assert.equal(summary.totalPaise, 245050);
  assert.equal(summary.hasAnyExpense, true);

  assert.equal(formatTooltipMonthTitle("2026-12", "Dec 2026"), "December 2026");
  assert.equal(formatCompactPaiseAxisTick(0, "INR"), "₹0");
  assert.equal(formatCompactPaiseAxisTick(160000, "INR"), "₹1,600");
  assert.ok(formatCompactPaiseAxisTick(150_000_00, "INR").includes("₹"));

  // Populated Recharts stacked bar render (scheduled + emergency + 6-month totals)
  const populatedChartHtml = renderToStaticMarkup(
    React.createElement(MonthlyExpenseChart, {
      monthlyExpenses: sample.monthlyExpenses,
      currency: "INR",
    })
  );
  assert.ok(populatedChartHtml.includes("Monthly Service Expenses"));
  assert.ok(populatedChartHtml.includes("6-Month Settled:"));
  assert.ok(populatedChartHtml.includes("₹2,450.50"));
  assert.ok(populatedChartHtml.includes("₹800"));
  assert.ok(populatedChartHtml.includes("₹1,650.50"));
  assert.ok(populatedChartHtml.includes("recharts-responsive-container"));

  // Tooltip renders full month title, Scheduled, Emergency, and Total Expenses
  const tooltipHtml = renderToStaticMarkup(
    React.createElement(MonthlyExpenseTooltip, {
      active: true,
      currency: "INR",
      payload: [
        {
          name: "Scheduled Services",
          value: 160000,
          payload: {
            monthKey: "2026-12",
            shortLabel: "Dec",
            fullLabel: "Dec 2026",
            tooltipTitle: "December 2026",
            scheduledExpensesPaise: 160000,
            emergencyExpensesPaise: 180000,
            settledExpensesPaise: 340000,
          },
        },
      ],
    })
  );
  assert.ok(tooltipHtml.includes("December 2026"));
  assert.ok(tooltipHtml.includes("Scheduled Services"));
  assert.ok(tooltipHtml.includes("₹1,600"));
  assert.ok(tooltipHtml.includes("Emergency Services"));
  assert.ok(tooltipHtml.includes("₹1,800"));
  assert.ok(tooltipHtml.includes("Total Expenses"));
  assert.ok(tooltipHtml.includes("₹3,400"));

  // Inactive tooltip renders empty
  const inactiveTooltipHtml = renderToStaticMarkup(
    React.createElement(MonthlyExpenseTooltip, {
      active: false,
      currency: "INR",
      payload: [],
    })
  );
  assert.equal(inactiveTooltipHtml, "");

  // Empty / missing monthly data
  const missingDataHtml = renderToStaticMarkup(
    React.createElement(MonthlyExpenseChart, {
      monthlyExpenses: [],
      currency: "INR",
    })
  );
  assert.ok(
    missingDataHtml.includes("Monthly expense records are currently unavailable.")
  );

  // Verify MonthlyExpenseChart uses strictly 2 stacked Bar segments (scheduled + emergency)
  const chartSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/user/dashboard/MonthlyExpenseChart.tsx"),
    "utf8"
  );
  assert.equal(chartSrc.includes('dataKey="scheduledExpensesPaise"'), true);
  assert.equal(chartSrc.includes('dataKey="emergencyExpensesPaise"'), true);
  assert.equal(chartSrc.includes('dataKey="settledExpensesPaise"'), false);
});

