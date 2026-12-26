import type { MediaType } from "../../domain/User/entities/Media.ts";

export type MediaPage = "landing" | "login" | "register";

export type MediaSection =
    | "hero"
    | "emergency"
    | "membership"
    | "login"
    | "register";

export type MediaSlotKey =
    | "landing-hero-background"
    | "landing-emergency-background"
    | "landing-membership-feature"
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

