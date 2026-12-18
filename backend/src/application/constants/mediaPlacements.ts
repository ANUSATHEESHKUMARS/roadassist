import type { MediaType } from "../../domain/User/entities/Media.js";

export type MediaPage = "landing" | "login" | "register";

export type MediaSection =
    | "hero"
    | "services"
    | "how-it-works"
    | "vehicles"
    | "why-roadassist"
    | "emergency"
    | "membership"
    | "final-cta"
    | "login"
    | "register";

export type MediaSlotKey =
    | "landing-hero-background"
    | "landing-hero-poster"
    | "landing-service-emergency-assist"
    | "landing-service-ev-support"
    | "landing-service-towing"
    | "landing-service-mechanical-triage"
    | "landing-how-step-01"
    | "landing-how-step-02"
    | "landing-how-step-03"
    | "landing-how-step-04"
    | "landing-vehicle-automobile"
    | "landing-vehicle-motorcycle"
    | "landing-vehicle-ev"
    | "landing-vehicle-commercial"
    | "landing-emergency-background"
    | "landing-membership-feature"
    | "landing-final-cta-background"
    | "login-hero-background"
    | "register-hero-background";

export interface MediaPlacementDefinition {
    readonly slotKey: MediaSlotKey;
    readonly page: MediaPage;
    readonly section: MediaSection;
    readonly label: string;
    readonly description: string;
    readonly allowedMediaTypes: readonly MediaType[];
    readonly decorativeByDefault: boolean;
}

export const MEDIA_PLACEMENTS: ReadonlyArray<MediaPlacementDefinition> = [
    {
        slotKey: "landing-hero-background",
        page: "landing",
        section: "hero",
        label: "Landing — Hero Background",
        description: "Primary full-bleed background image or video behind the landing headline.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "landing-hero-poster",
        page: "landing",
        section: "hero",
        label: "Landing — Hero Video Poster",
        description: "Static poster image shown before hero video playback begins.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: true,
    },
    {
        slotKey: "landing-service-emergency-assist",
        page: "landing",
        section: "services",
        label: "Landing — Service Card 1 (Emergency Assist)",
        description: "Card artwork for Emergency Roadside Assist.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-service-ev-support",
        page: "landing",
        section: "services",
        label: "Landing — Service Card 2 (EV Support)",
        description: "Card artwork for Electric Vehicle Roadside Support.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-service-towing",
        page: "landing",
        section: "services",
        label: "Landing — Service Card 3 (Vehicle Recovery & Towing)",
        description: "Card artwork for Recovery and Transport.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-service-mechanical-triage",
        page: "landing",
        section: "services",
        label: "Landing — Service Card 4 (On-Site Mechanical Help)",
        description: "Card artwork for On-Site Mechanical Repairs.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-01",
        page: "landing",
        section: "how-it-works",
        label: "Landing — How It Works Step 1",
        description: "Illustration for selecting a vehicle from your garage.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-02",
        page: "landing",
        section: "how-it-works",
        label: "Landing — How It Works Step 2",
        description: "Illustration for sharing location and issue details.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-03",
        page: "landing",
        section: "how-it-works",
        label: "Landing — How It Works Step 3",
        description: "Illustration for connecting with available mechanics.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-04",
        page: "landing",
        section: "how-it-works",
        label: "Landing — How It Works Step 4",
        description: "Illustration for tracking progress and completing payment.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-automobile",
        page: "landing",
        section: "vehicles",
        label: "Landing — Vehicle Category: Automobiles & SUVs",
        description: "Preview image for the Automobiles & SUVs category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-motorcycle",
        page: "landing",
        section: "vehicles",
        label: "Landing — Vehicle Category: Motorcycles",
        description: "Preview image for the Motorcycles category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-ev",
        page: "landing",
        section: "vehicles",
        label: "Landing — Vehicle Category: Electric Vehicles",
        description: "Preview image for the Electric Vehicles category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-commercial",
        page: "landing",
        section: "vehicles",
        label: "Landing — Vehicle Category: Commercial Vehicles",
        description: "Preview image for the Commercial Vehicles category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-emergency-background",
        page: "landing",
        section: "emergency",
        label: "Landing — Emergency Section Backdrop",
        description: "Background image or video behind the emergency assistance CTA.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "landing-membership-feature",
        page: "landing",
        section: "membership",
        label: "Landing — Portal Overview / Membership Visual",
        description: "Visual panel in the platform overview section.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-final-cta-background",
        page: "landing",
        section: "final-cta",
        label: "Landing — Final CTA Background",
        description: "Background image or video behind the closing call-to-action.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "login-hero-background",
        page: "login",
        section: "login",
        label: "Login — Promotional Background",
        description: "Promotional background image or video on the Login page.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "register-hero-background",
        page: "register",
        section: "register",
        label: "Registration — Promotional Background",
        description: "Promotional background image or video on the Registration page.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
];

const PLACEMENT_MAP: ReadonlyMap<MediaSlotKey, MediaPlacementDefinition> = new Map(
    MEDIA_PLACEMENTS.map((placement) => [placement.slotKey, placement])
);

const VALID_PAGES: ReadonlySet<string> = new Set<MediaPage>([
    "landing",
    "login",
    "register",
]);

export function isValidMediaPage(value: unknown): value is MediaPage {
    return typeof value === "string" && VALID_PAGES.has(value);
}

export function isValidMediaSlotKey(value: unknown): value is MediaSlotKey {
    return typeof value === "string" && PLACEMENT_MAP.has(value as MediaSlotKey);
}

export function getMediaPlacement(
    slotKey: string
): MediaPlacementDefinition | undefined {
    return PLACEMENT_MAP.get(slotKey as MediaSlotKey);
}

export function getMediaPlacementsByPage(
    page: MediaPage
): readonly MediaPlacementDefinition[] {
    return MEDIA_PLACEMENTS.filter((placement) => placement.page === page);
}

export function isMediaTypeAllowedForPlacement(
    placement: MediaPlacementDefinition,
    mediaType: MediaType
): boolean {
    return placement.allowedMediaTypes.includes(mediaType);
}

