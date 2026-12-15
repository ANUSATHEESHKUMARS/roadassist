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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let apiClient: { defaults: { adapter?: AxiosAdapter } };
let csrfService: typeof import("../src/services/csrfService.js");
let vehicleAssistantService: typeof import("../src/services/user/vehicleAssistantService.js")["vehicleAssistantService"];
let buildEmergencyAssistPath: typeof import("../src/utils/vehicleAssistantNav.js")["buildEmergencyAssistPath"];
let buildScheduledBookingPath: typeof import("../src/utils/vehicleAssistantNav.js")["buildScheduledBookingPath"];
let VehicleAssistantPage: typeof import("../src/pages/user/VehicleAssistantPage.js")["VehicleAssistantPage"];
let AssistantChat: typeof import("../src/components/user/ai/AssistantChat.js")["AssistantChat"];
let Sidebar: typeof import("../src/components/layout/user/Sidebar.js")["Sidebar"];
let Header: typeof import("../src/components/layout/user/Header.js")["Header"];
let LandingNavbar: typeof import("../src/components/landing/LandingNavbar.js")["LandingNavbar"];
let ToastProvider: typeof import("../src/components/ui/toast/ToastProvider.js")["ToastProvider"];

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
    location: { origin: "http://localhost:5173", href: "http://localhost:5173/user/ai-assistant" },
    localStorage: fakeStorage,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };

  vite = await createServer({
    root: frontendRoot,
    server: { middlewareMode: true },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    ssr: {
      external: ["react", "react-dom", "react-dom/server", "react-router-dom", "lucide-react"],
    },
  });

  const [apiMod, csrfMod, svcMod, navMod, pageMod, chatMod, sidebarMod, headerMod, landingNavMod, toastMod] = await Promise.all([
    vite.ssrLoadModule("/src/services/apiClient.ts"),
    vite.ssrLoadModule("/src/services/csrfService.ts"),
    vite.ssrLoadModule("/src/services/user/vehicleAssistantService.ts"),
    vite.ssrLoadModule("/src/utils/vehicleAssistantNav.ts"),
    vite.ssrLoadModule("/src/pages/user/VehicleAssistantPage.tsx"),
    vite.ssrLoadModule("/src/components/user/ai/AssistantChat.tsx"),
    vite.ssrLoadModule("/src/components/layout/user/Sidebar.tsx"),
    vite.ssrLoadModule("/src/components/layout/user/Header.tsx"),
    vite.ssrLoadModule("/src/components/landing/LandingNavbar.tsx"),
    vite.ssrLoadModule("/src/components/ui/toast/ToastProvider.tsx"),
  ]);

  assert.equal(typeof apiMod.default, "function");
  assert.equal(typeof csrfMod.clearCsrfToken, "function");
  assert.equal(typeof svcMod.vehicleAssistantService, "object");
  assert.equal(typeof navMod.buildEmergencyAssistPath, "function");
  assert.equal(typeof navMod.buildScheduledBookingPath, "function");
  assert.equal(typeof pageMod.VehicleAssistantPage, "function");
  assert.equal(typeof chatMod.AssistantChat, "function");
  assert.equal(typeof sidebarMod.Sidebar, "function");
  assert.equal(typeof headerMod.Header, "function");
  assert.equal(typeof landingNavMod.LandingNavbar, "function");
  assert.equal(typeof toastMod.ToastProvider, "function");

  apiClient = apiMod.default;
  csrfService = csrfMod as typeof csrfService;
  vehicleAssistantService = svcMod.vehicleAssistantService;
  buildEmergencyAssistPath = navMod.buildEmergencyAssistPath;
  buildScheduledBookingPath = navMod.buildScheduledBookingPath;
  VehicleAssistantPage = pageMod.VehicleAssistantPage;
  AssistantChat = chatMod.AssistantChat;
  Sidebar = sidebarMod.Sidebar;
  Header = headerMod.Header;
  LandingNavbar = landingNavMod.LandingNavbar;
  ToastProvider = toastMod.ToastProvider;
});

test.after(async () => {
  await vite?.close();
});

test("vehicleAssistantService posts to /ai/vehicle-assistant with X-CSRF-Token", async () => {
  const originalAdapter = apiClient.defaults.adapter;
  csrfService.clearCsrfToken();
  const captured: Array<{ method: string; url: string; csrf?: string; data?: unknown }> = [];

  apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => {
    const url = config.url ?? "";
    const headers = config.headers as Record<string, string | undefined>;
    if (url.endsWith("/auth/csrf-token")) {
      return {
        data: { success: true, csrfToken: "csrf-ai-token-123" },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    }

    captured.push({
      method: (config.method ?? "GET").toUpperCase(),
      url,
      csrf: headers["X-CSRF-Token"] ?? headers["x-csrf-token"],
      data: config.data ? JSON.parse(String(config.data)) : undefined,
    });

    return {
      data: {
        success: true,
        message: "ok",
        data: {
          conversationId: "conv-123",
          disclaimer: "Informational only",
          fallbackUsed: false,
          conversationSaved: true,
          safetyAlert: {
            isCritical: false,
            callPublicEmergency: false,
            requiresEmergencyAssistance: false,
            matchedSignals: [],
          },
          message: "Battery or starter solenoid may be weak.",
          possibleCauses: ["Discharged battery"],
          followUpQuestions: ["Do lights dim when turning the key?"],
          recommendations: [],
          urgency: "medium",
          safetyAdvice: ["Avoid prolonged cranking."],
        },
      },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  }) as AxiosAdapter;

  try {
    const res = await vehicleAssistantService.analyzeProblem({
      vehicleId: "veh-1",
      message: "Car won't start",
    });
    assert.equal(res.conversationId, "conv-123");
    assert.equal(captured[0]?.method, "POST");
    assert.equal(captured[0]?.url, "/ai/vehicle-assistant");
    assert.equal(captured[0]?.csrf, "csrf-ai-token-123");
    assert.deepEqual(captured[0]?.data, { vehicleId: "veh-1", message: "Car won't start" });
  } finally {
    apiClient.defaults.adapter = originalAdapter;
    csrfService.clearCsrfToken();
  }
});

test("Recommendation path builders map validated category/vehicle to emergency and scheduled routes without automatic actions", () => {
  const emergencyUrl = buildEmergencyAssistPath({
    vehicleId: "veh_42",
    recommendation: {
      categoryId: "cat_1",
      categoryName: "Brake Service",
      subcategoryId: "sub_1",
      subcategoryName: "Hydraulic Brake Repair",
      reason: "Brake pedal drops cleanly to floor.",
      recommendedFlow: "emergency",
      emergencyIssueCategory: "brake",
    },
    userProblemSummary: "Brake pedal feels spongy",
  });
  assert.ok(emergencyUrl.startsWith("/user/emergency?"));
  assert.ok(emergencyUrl.includes("vehicleId=veh_42"));
  assert.ok(emergencyUrl.includes("issueCategory=brake"));

  const bookingUrl = buildScheduledBookingPath({
    vehicleId: "veh_42",
    recommendation: {
      categoryId: "cat_2",
      categoryName: "Battery & Electrical",
      reason: "Weak crank on cold morning start.",
      recommendedFlow: "scheduled",
    },
    userProblemSummary: "Slow crank in the morning",
  });
  assert.ok(bookingUrl.startsWith("/user/book-service?"));
  assert.ok(bookingUrl.includes("vehicleId=veh_42"));
  assert.ok(bookingUrl.includes("serviceType=Battery"));
});

test("SSR renders VehicleAssistantPage, critical AssistantChat state, User Sidebar link, and verifies safe client invariants", () => {
  const pageMarkup = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/ai-assistant"] },
      React.createElement(ToastProvider, null, React.createElement(VehicleAssistantPage))
    )
  );
  assert.match(pageMarkup, /AI Vehicle Assistant/);
  assert.match(pageMarkup, /Safety &amp; Accuracy Notice/);

  const criticalChatMarkup = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/ai-assistant"] },
      React.createElement(AssistantChat, {
        selectedVehicle: {
          id: "veh_1",
          userId: "user_1",
          registrationNumber: "KL-07-AA-0001",
          vehicleType: "car",
          brand: "Maruti",
          model: "Baleno",
          year: 2022,
          fuelType: "petrol",
          color: "Silver",
        },
        messages: [
          {
            id: "u1",
            role: "user",
            content: "Smoke coming from engine bonnet",
            createdAt: "2026-12-15T10:00:00Z",
          },
          {
            id: "a1",
            role: "assistant",
            content: "Please stop the car immediately and keep safe distance.",
            createdAt: "2026-12-15T10:00:02Z",
            analysis: {
              disclaimer: "Informational guidance only",
              fallbackUsed: true,
              conversationSaved: false,
              safetyAlert: {
                isCritical: true,
                callPublicEmergency: true,
                requiresEmergencyAssistance: true,
                emergencyIssueCategory: "overheating",
                matchedSignals: ["smoke_or_fire"],
              },
              possibleCauses: ["Coolant leak or electrical fault"],
              followUpQuestions: ["Are you safely off the road?"],
              recommendations: [
                {
                  categoryId: "cat_engine",
                  categoryName: "Engine & Cooling",
                  reason: "Overheating and smoke inspection",
                  recommendedFlow: "emergency",
                  emergencyIssueCategory: "overheating",
                },
              ],
              urgency: "critical",
              safetyAdvice: ["Do not open bonnet while smoke or steam is rising."],
            },
          },
        ],
        conversationId: "conv-xyz",
        inputMessage: "",
        onInputChange: () => undefined,
        onSend: () => undefined,
        onRetry: () => undefined,
        onResetConversation: () => undefined,
        isSending: false,
        requestError: "Provider busy",
        failedPrompt: "Smoke coming from engine bonnet",
      })
    )
  );
  assert.match(criticalChatMarkup, /Immediate Safety Precaution Required/);
  assert.match(criticalChatMarkup, /Critical Safety Risk/);
  assert.match(criticalChatMarkup, /Safety Fallback/);
  assert.match(criticalChatMarkup, /History not saved temporarily/);
  assert.match(criticalChatMarkup, /Engine &amp; Cooling/);
  assert.match(criticalChatMarkup, /Request Emergency Help/);
  assert.match(criticalChatMarkup, /Book Scheduled Service/);
  assert.match(criticalChatMarkup, /Retry/);

  const sidebarMarkup = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/ai-assistant"] },
      React.createElement(Sidebar, { isOpen: true, onClose: () => undefined })
    )
  );
  assert.match(sidebarMarkup, /AI Assistant/);
  assert.match(sidebarMarkup, /\/user\/ai-assistant/);
  assert.match(sidebarMarkup, /Close navigation menu/);

  const headerMarkup = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/ai-assistant"] },
      React.createElement(
        ToastProvider,
        null,
        React.createElement(Header, { onMenuClick: () => undefined })
      )
    )
  );
  assert.match(headerMarkup, /Toggle navigation menu/);

  const landingNavMarkup = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/"] },
      React.createElement(LandingNavbar, {
        data: {
          brandName: "RoadAssist",
          links: [],
          loginButton: { label: "Sign In", href: "/login" },
          ctaButton: { label: "Get Assistance", href: "/register", isPrimary: true },
        },
      })
    )
  );
  assert.match(landingNavMarkup, /RoadAssist/);

  const landingNavSource = fs.readFileSync(path.join(frontendRoot, "src/components/landing/LandingNavbar.tsx"), "utf8");
  assert.ok(landingNavSource.includes('user.activeRole === "user"'));
  assert.ok(landingNavSource.includes('to="/user/ai-assistant"'));
  assert.ok(landingNavSource.includes("AI Assistant"));

  const expiredChatMarkup = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/user/ai-assistant"] },
      React.createElement(AssistantChat, {
        selectedVehicle: null,
        messages: [],
        conversationId: null,
        isConversationExpired: true,
        inputMessage: "",
        onInputChange: () => undefined,
        onSend: () => undefined,
        onRetry: () => undefined,
        onResetConversation: () => undefined,
        isSending: false,
        requestError: "Previous AI conversation expired",
        failedPrompt: "Why does engine stall?",
      })
    )
  );
  assert.match(expiredChatMarkup, /Start New Conversation/);
  assert.match(expiredChatMarkup, /Ask Again in New Chat/);

  const userLayoutSource = fs.readFileSync(path.join(frontendRoot, "src/components/layout/user/UserLayout.tsx"), "utf8");
  assert.ok(userLayoutSource.includes("setIsSidebarOpen"));
  assert.ok(userLayoutSource.includes("onMenuClick"));

  const sidebarSource = fs.readFileSync(path.join(frontendRoot, "src/components/layout/user/Sidebar.tsx"), "utf8");
  assert.ok(sidebarSource.includes("translate-x-0"));
  assert.ok(sidebarSource.includes("onClick={() => onClose?.()}"));

  const userRoutesSource = fs.readFileSync(path.join(frontendRoot, "src/routes/UserRoutes.tsx"), "utf8");
  assert.ok(userRoutesSource.includes('path: "ai-assistant"'));

  const hookSource = fs.readFileSync(path.join(frontendRoot, "src/hooks/useVehicleAssistant.ts"), "utf8");
  assert.equal(hookSource.includes("localStorage"), false);
  assert.ok(hookSource.includes("inFlightRef"));
  assert.ok(hookSource.includes("sessionGenerationRef"));
  assert.ok(hookSource.includes("CONVERSATION_EXPIRED"));
  assert.ok(hookSource.includes("setConversationId(null)"));

  const chatMsgSource = fs.readFileSync(path.join(frontendRoot, "src/components/user/ai/ChatMessage.tsx"), "utf8");
  assert.equal(chatMsgSource.includes("dangerouslySetInnerHTML"), false);

  const emergencySource = fs.readFileSync(path.join(frontendRoot, "src/pages/user/EmergencyRequestPage.tsx"), "utf8");
  assert.ok(emergencySource.includes("useSearchParams"));

  const bookingSource = fs.readFileSync(path.join(frontendRoot, "src/pages/user/ScheduledBookingPage.tsx"), "utf8");
  assert.ok(bookingSource.includes("useSearchParams"));
});

