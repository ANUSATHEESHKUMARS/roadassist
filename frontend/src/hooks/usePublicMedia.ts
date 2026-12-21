import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getPublicMedia } from "@/services/mediaService";
import type {
    MediaPage,
    MediaSlotKey,
    PublicMediaResponseData,
} from "@/types/media";

const REFRESH_BUFFER_SECONDS = 60;
const MIN_REFRESH_DELAY_MS = 5000;

export interface UsePublicMediaResult {
    mediaItems: PublicMediaResponseData[];
    mediaBySlot: Map<MediaSlotKey, PublicMediaResponseData>;
    isLoading: boolean;
    hasError: boolean;
    getSlotMedia: (slotKey: MediaSlotKey) => PublicMediaResponseData | undefined;
    handleMediaLoadError: (slotKey?: MediaSlotKey) => Promise<void>;
    refreshMedia: () => Promise<void>;
}

export function usePublicMedia(page?: MediaPage): UsePublicMediaResult {
    const [mediaItems, setMediaItems] = useState<PublicMediaResponseData[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [hasError, setHasError] = useState<boolean>(false);

    const requestIdRef = useRef(0);
    const abortControllerRef = useRef<AbortController | null>(null);
    const retriedSlotsRef = useRef<Set<string>>(new Set());
    const mountedRef = useRef(true);

    const fetchMedia = useCallback(
        async (isErrorRecovery = false) => {
            abortControllerRef.current?.abort();
            const controller = new AbortController();
            abortControllerRef.current = controller;
            const currentRequestId = ++requestIdRef.current;

            if (!isErrorRecovery) {
                setIsLoading(true);
            }

            try {
                const response = await getPublicMedia(
                    page ? { page } : undefined,
                    { signal: controller.signal }
                );

                if (
                    !mountedRef.current ||
                    currentRequestId !== requestIdRef.current
                ) {
                    return;
                }

                const items = Array.isArray(response?.data) ? response.data : [];
                setMediaItems(items);
                setHasError(false);

                if (!isErrorRecovery) {
                    retriedSlotsRef.current.clear();
                }
            } catch (error: unknown) {
                if (controller.signal.aborted) {
                    return;
                }
                if (
                    !mountedRef.current ||
                    currentRequestId !== requestIdRef.current
                ) {
                    return;
                }
                setHasError(true);
                if (!isErrorRecovery && error instanceof Error) {
                    // Fail open cleanly: public pages remain usable without media
                }
            } finally {
                if (
                    mountedRef.current &&
                    currentRequestId === requestIdRef.current
                ) {
                    setIsLoading(false);
                }
            }
        },
        [page]
    );

    useEffect(() => {
        mountedRef.current = true;
        let cancelled = false;

        void Promise.resolve().then(() => {
            if (!cancelled && mountedRef.current) {
                void fetchMedia(false);
            }
        });

        return () => {
            cancelled = true;
            mountedRef.current = false;
            abortControllerRef.current?.abort();
        };
    }, [fetchMedia]);

    // Schedule silent background refresh shortly before signed URL expiry
    useEffect(() => {
        if (mediaItems.length === 0) {
            return;
        }

        let earliestDelayMs: number | null = null;
        const now = Date.now();

        for (const item of mediaItems) {
            const expiresAtMs = Date.parse(item.urlExpiresAt);
            if (!Number.isFinite(expiresAtMs)) {
                continue;
            }
            const refreshAtMs = expiresAtMs - REFRESH_BUFFER_SECONDS * 1000;
            const delayMs = Math.max(MIN_REFRESH_DELAY_MS, refreshAtMs - now);
            if (earliestDelayMs === null || delayMs < earliestDelayMs) {
                earliestDelayMs = delayMs;
            }
        }

        if (earliestDelayMs === null) {
            return;
        }

        const timerId = window.setTimeout(() => {
            if (mountedRef.current) {
                fetchMedia(false);
            }
        }, earliestDelayMs);

        return () => {
            window.clearTimeout(timerId);
        };
    }, [fetchMedia, mediaItems]);

    const mediaBySlot = useMemo(() => {
        const map = new Map<MediaSlotKey, PublicMediaResponseData>();
        for (const item of mediaItems) {
            if (item.slotKey && !map.has(item.slotKey)) {
                map.set(item.slotKey, item);
            }
        }
        return map;
    }, [mediaItems]);

    const getSlotMedia = useCallback(
        (slotKey: MediaSlotKey): PublicMediaResponseData | undefined =>
            mediaBySlot.get(slotKey),
        [mediaBySlot]
    );

    const handleMediaLoadError = useCallback(
        async (slotKey?: MediaSlotKey) => {
            const guardKey = slotKey ?? "__page_media__";
            if (retriedSlotsRef.current.has(guardKey)) {
                return;
            }
            retriedSlotsRef.current.add(guardKey);
            await fetchMedia(true);
        },
        [fetchMedia]
    );

    return {
        mediaItems,
        mediaBySlot,
        isLoading,
        hasError,
        getSlotMedia,
        handleMediaLoadError,
        refreshMedia: () => fetchMedia(false),
    };
}

