import { EmergencyRequest } from "../../domain/User/entities/EmergencyRequest.js";
import type { IFileStorageService } from "../contracts/IFileStorageService.js";

export const DEFAULT_EMERGENCY_IMAGE_URL_TTL_SECONDS = 900;

const HTTP_URL_REGEX = /^https?:\/\//i;
const URI_SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function isHttpImageUrl(value: string): boolean {
    return HTTP_URL_REGEX.test(value);
}

export function isSafeEmergencyImageKey(value: string): boolean {
    if (!value || value.includes("..")) {
        return false;
    }
    return !URI_SCHEME_REGEX.test(value);
}

/**
 * Resolves stored emergency issue image references (private S3 keys or HTTP URLs)
 * into usable short-lived URLs while safely skipping invalid or unresolvable entries.
 */
export async function resolveIssueImageUrls(
    rawImages: unknown,
    fileStorageService?: IFileStorageService,
    expiresInSeconds = DEFAULT_EMERGENCY_IMAGE_URL_TTL_SECONDS
): Promise<string[]> {
    if (!Array.isArray(rawImages) || rawImages.length === 0) {
        return [];
    }

    const resolved = await Promise.all(
        rawImages.map(async (entry): Promise<string | null> => {
            if (typeof entry !== "string") {
                return null;
            }

            const trimmed = entry.trim();
            if (!trimmed) {
                return null;
            }

            if (isHttpImageUrl(trimmed)) {
                return trimmed;
            }

            if (!isSafeEmergencyImageKey(trimmed) || !fileStorageService) {
                return null;
            }

            try {
                const signedUrl = await fileStorageService.getUrl(
                    trimmed,
                    expiresInSeconds
                );
                if (typeof signedUrl !== "string") {
                    return null;
                }
                const normalized = signedUrl.trim();
                return isHttpImageUrl(normalized) ? normalized : null;
            } catch {
                return null;
            }
        })
    );

    return resolved.filter((url): url is string => url !== null);
}

/**
 * Returns a cloned EmergencyRequest instance whose issueImages are resolved
 * to short-lived HTTP URLs without mutating the source domain entity.
 */
export async function withResolvedIssueImages(
    request: EmergencyRequest,
    fileStorageService?: IFileStorageService,
    expiresInSeconds = DEFAULT_EMERGENCY_IMAGE_URL_TTL_SECONDS
): Promise<EmergencyRequest> {
    const resolvedImages = await resolveIssueImageUrls(
        request.issueImages,
        fileStorageService,
        expiresInSeconds
    );

    return new EmergencyRequest(
        request.userId,
        request.vehicleId,
        request.location,
        request.emergencyIssueCategory,
        request.issueTitle,
        request.issueDescription,
        resolvedImages,
        request.status,
        request.assignedMechanicId,
        request.rejectedByMechanicIds,
        request.id,
        request.createdAt,
        request.updatedAt,
        request.acceptedAt,
        request.travelStartedAt,
        request.arrivedAt,
        request.completedAt,
        request.cancelledAt,
        request.cancellationReason
    );
}
