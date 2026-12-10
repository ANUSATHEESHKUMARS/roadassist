const USABLE_IMAGE_SRC_REGEX = /^(https?:\/\/|blob:|data:image\/)/i;

export function isUsableEmergencyImageSrc(src: unknown): src is string {
    if (typeof src !== "string") {
        return false;
    }
    const trimmed = src.trim();
    return trimmed.length > 0 && USABLE_IMAGE_SRC_REGEX.test(trimmed);
}

