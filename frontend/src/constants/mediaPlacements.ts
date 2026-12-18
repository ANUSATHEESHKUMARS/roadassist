export type MediaPage = "landing" | "login" | "register";

export type MediaType = "image" | "video";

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

export const PUBLIC_MEDIA_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const PUBLIC_MEDIA_MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH = 240;

export const ALLOWED_PUBLIC_IMAGE_MIME_TYPES: readonly string[] = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

export const ALLOWED_PUBLIC_VIDEO_MIME_TYPES: readonly string[] = [
    "video/mp4",
    "video/webm",
];

export const MEDIA_PAGE_LABELS: Record<MediaPage, string> = {
    landing: "Landing Page",
    login: "Login Page",
    register: "Registration Page",
};

export const MEDIA_PLACEMENTS: ReadonlyArray<MediaPlacementDefinition> = [
    {
        slotKey: "landing-hero-background",
        page: "landing",
        section: "hero",
        label: "Hero Background",
        description: "Primary full-bleed background image or video behind the hero headline.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "landing-hero-poster",
        page: "landing",
        section: "hero",
        label: "Hero Video Poster",
        description: "Static poster image shown before hero video playback begins.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: true,
    },
    {
        slotKey: "landing-service-emergency-assist",
        page: "landing",
        section: "services",
        label: "Service Card 1 — Emergency Roadside Assist",
        description: "Card background image for Emergency Roadside Assist.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-service-ev-support",
        page: "landing",
        section: "services",
        label: "Service Card 2 — Electric Vehicle Support",
        description: "Card background image for Electric Vehicle Roadside Support.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-service-towing",
        page: "landing",
        section: "services",
        label: "Service Card 3 — Vehicle Recovery & Towing",
        description: "Card background image for Recovery and Transport.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-service-mechanical-triage",
        page: "landing",
        section: "services",
        label: "Service Card 4 — On-Site Mechanical Help",
        description: "Card background image for On-Site Mechanical Repairs.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-01",
        page: "landing",
        section: "how-it-works",
        label: "How It Works — Step 01",
        description: "Step 01 illustration (Select Enrolled Vehicle).",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-02",
        page: "landing",
        section: "how-it-works",
        label: "How It Works — Step 02",
        description: "Step 02 illustration (Share Location & Issue).",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-03",
        page: "landing",
        section: "how-it-works",
        label: "How It Works — Step 03",
        description: "Step 03 illustration (Connect With Mechanics).",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-how-step-04",
        page: "landing",
        section: "how-it-works",
        label: "How It Works — Step 04",
        description: "Step 04 illustration (Track & Complete Service).",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-automobile",
        page: "landing",
        section: "vehicles",
        label: "Vehicle Category — Automobiles & SUVs",
        description: "Preview image for the Automobiles & SUVs category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-motorcycle",
        page: "landing",
        section: "vehicles",
        label: "Vehicle Category — Motorcycles",
        description: "Preview image for the Motorcycles category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-ev",
        page: "landing",
        section: "vehicles",
        label: "Vehicle Category — Electric Vehicles",
        description: "Preview image for the Electric Vehicles category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-vehicle-commercial",
        page: "landing",
        section: "vehicles",
        label: "Vehicle Category — Commercial Vehicles",
        description: "Preview image for the Commercial Vehicles category.",
        allowedMediaTypes: ["image"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-emergency-background",
        page: "landing",
        section: "emergency",
        label: "Emergency Section Backdrop",
        description: "Full-bleed image or video behind the Emergency Assistance CTA.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "landing-membership-feature",
        page: "landing",
        section: "membership",
        label: "Platform Overview Visual",
        description: "Visual panel in the Platform Overview / Accounts section.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: false,
    },
    {
        slotKey: "landing-final-cta-background",
        page: "landing",
        section: "final-cta",
        label: "Final CTA Background",
        description: "Background image or video behind the closing call-to-action.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "login-hero-background",
        page: "login",
        section: "login",
        label: "Login Promotional Background",
        description: "Full-page promotional backdrop rendered behind the Login card.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
    {
        slotKey: "register-hero-background",
        page: "register",
        section: "register",
        label: "Registration Promotional Background",
        description: "Full-page promotional backdrop rendered behind Registration.",
        allowedMediaTypes: ["image", "video"],
        decorativeByDefault: true,
    },
];

const PLACEMENT_MAP: ReadonlyMap<MediaSlotKey, MediaPlacementDefinition> = new Map(
    MEDIA_PLACEMENTS.map((placement) => [placement.slotKey, placement])
);

export function getMediaPlacement(
    slotKey: string | undefined | null
): MediaPlacementDefinition | undefined {
    if (!slotKey) {
        return undefined;
    }
    return PLACEMENT_MAP.get(slotKey as MediaSlotKey);
}

export function getPlacementsByPage(
    page: MediaPage
): readonly MediaPlacementDefinition[] {
    return MEDIA_PLACEMENTS.filter((placement) => placement.page === page);
}

export function getAcceptedMimeTypesForPlacement(
    placement?: MediaPlacementDefinition
): readonly string[] {
    if (!placement) {
        return [...ALLOWED_PUBLIC_IMAGE_MIME_TYPES, ...ALLOWED_PUBLIC_VIDEO_MIME_TYPES];
    }

    const allowsVideo = placement.allowedMediaTypes.includes("video");
    return allowsVideo
        ? [...ALLOWED_PUBLIC_IMAGE_MIME_TYPES, ...ALLOWED_PUBLIC_VIDEO_MIME_TYPES]
        : ALLOWED_PUBLIC_IMAGE_MIME_TYPES;
}

export function getAcceptAttributeForPlacement(
    placement?: MediaPlacementDefinition
): string {
    const allowsVideo = !placement || placement.allowedMediaTypes.includes("video");
    return allowsVideo
        ? ".jpg,.jpeg,.png,.webp,.mp4,.webm"
        : ".jpg,.jpeg,.png,.webp";
}

export function validatePublicMediaClientFile(
    file: File,
    placement?: MediaPlacementDefinition
): string | null {
    if (file.size <= 0) {
        return "Selected file is empty. Please choose a valid media file.";
    }

    const normalizedMime =
        file.type.toLowerCase() === "image/jpg" ? "image/jpeg" : file.type.toLowerCase();

    const isImage = ALLOWED_PUBLIC_IMAGE_MIME_TYPES.includes(normalizedMime);
    const isVideo = ALLOWED_PUBLIC_VIDEO_MIME_TYPES.includes(normalizedMime);

    if (!isImage && !isVideo) {
        return "Unsupported file type. Allowed formats: JPG, PNG, WebP, MP4, and WebM.";
    }

    const dotIndex = file.name.lastIndexOf(".");
    const ext = dotIndex !== -1 ? file.name.slice(dotIndex).toLowerCase() : "";
    const validExtension =
        (normalizedMime === "image/jpeg" && (ext === ".jpg" || ext === ".jpeg")) ||
        (normalizedMime === "image/png" && ext === ".png") ||
        (normalizedMime === "image/webp" && ext === ".webp") ||
        (normalizedMime === "video/mp4" && ext === ".mp4") ||
        (normalizedMime === "video/webm" && ext === ".webm");

    if (!validExtension) {
        return "File extension does not match the selected media format.";
    }

    if (placement && !placement.allowedMediaTypes.includes(isImage ? "image" : "video")) {
        return `Placement "${placement.label}" accepts images only (JPG, PNG, WebP).`;
    }

    if (isImage && file.size > PUBLIC_MEDIA_MAX_IMAGE_BYTES) {
        return "Image size exceeds the 5 MB maximum limit.";
    }

    if (isVideo && file.size > PUBLIC_MEDIA_MAX_VIDEO_BYTES) {
        return "Video size exceeds the 50 MB maximum limit.";
    }

    return null;
}

export function formatMediaFormatBadge(mimeType: string, mediaType: MediaType): string {
    const normalized = mimeType.toLowerCase();
    if (normalized === "image/jpeg" || normalized === "image/jpg") return "JPG";
    if (normalized === "image/png") return "PNG";
    if (normalized === "image/webp") return "WEBP";
    if (normalized === "video/mp4") return "MP4";
    if (normalized === "video/webm") return "WEBM";
    return mediaType === "video" ? "VIDEO" : "IMG";
}

