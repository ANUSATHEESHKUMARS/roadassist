import { useMemo, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    ImageOff,
    Loader2,
    Maximize2,
    RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { isUsableEmergencyImageSrc } from "@/utils/emergencyImage";

interface EmergencyIssuePhotoGalleryProps {
    images?: ReadonlyArray<string | null | undefined> | null;
    title?: string;
    altPrefix?: string;
    loading?: boolean;
    onRetry?: () => Promise<void> | void;
    className?: string;
}

type ThumbnailLoadStatus = "loading" | "loaded" | "error";

export function EmergencyIssuePhotoGallery({
    images,
    title = "Issue Photos",
    altPrefix = "Emergency issue photo",
    loading = false,
    onRetry,
    className = "",
}: EmergencyIssuePhotoGalleryProps) {
    const [loadStates, setLoadStates] = useState<
        Record<string, ThumbnailLoadStatus>
    >({});
    const [retryAttempts, setRetryAttempts] = useState<Record<number, number>>(
        {}
    );
    const [retryingIndex, setRetryingIndex] = useState<number | null>(null);
    const [retryErrors, setRetryErrors] = useState<Record<number, string>>({});
    const [previewIndex, setPreviewIndex] = useState<number | null>(null);

    const normalizedEntries = useMemo(() => {
        if (!Array.isArray(images)) {
            return [];
        }
        return images
            .filter(
                (entry): entry is string =>
                    typeof entry === "string" && entry.trim().length > 0
            )
            .map((entry) => entry.trim());
    }, [images]);

    const getAttemptKey = (idx: number, src: string): string => {
        const attempt = retryAttempts[idx] ?? 0;
        return `${idx}:${attempt}:${src}`;
    };

    const usableIndices = useMemo(() => {
        const indices: number[] = [];
        normalizedEntries.forEach((src, idx) => {
            const attempt = retryAttempts[idx] ?? 0;
            const key = `${idx}:${attempt}:${src}`;
            if (isUsableEmergencyImageSrc(src) && loadStates[key] !== "error") {
                indices.push(idx);
            }
        });
        return indices;
    }, [normalizedEntries, loadStates, retryAttempts]);

    const handleRetryTile = async (idx: number) => {
        if (!onRetry || retryingIndex !== null) {
            return;
        }

        setRetryingIndex(idx);
        setRetryErrors((prev) => {
            if (!(idx in prev)) return prev;
            const next = { ...prev };
            delete next[idx];
            return next;
        });

        try {
            await onRetry();
            setRetryAttempts((prev) => ({
                ...prev,
                [idx]: (prev[idx] ?? 0) + 1,
            }));
        } catch {
            setRetryErrors((prev) => ({
                ...prev,
                [idx]: "Unable to refresh photo link. Please try again.",
            }));
        } finally {
            setRetryingIndex(null);
        }
    };

    if (loading && normalizedEntries.length === 0) {
        return (
            <div className={`space-y-2 ${className}`.trim()}>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin text-primary" />
                    <span>Loading photos…</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[0, 1].map((placeholder) => (
                        <div
                            key={placeholder}
                            className="aspect-[4/3] w-full animate-pulse rounded-lg border border-border bg-muted/40"
                        />
                    ))}
                </div>
            </div>
        );
    }

    if (normalizedEntries.length === 0) {
        return null;
    }

    const activeSrc =
        previewIndex !== null ? normalizedEntries[previewIndex] : undefined;
    const activeStateKey =
        previewIndex !== null && activeSrc
            ? getAttemptKey(previewIndex, activeSrc)
            : null;
    const activeUsablePos =
        previewIndex !== null ? usableIndices.indexOf(previewIndex) : -1;
    const canPreviewActive =
        previewIndex !== null &&
        isUsableEmergencyImageSrc(activeSrc) &&
        activeStateKey !== null &&
        loadStates[activeStateKey] !== "error";

    const goToRelativeUsable = (offset: number) => {
        if (usableIndices.length <= 1 || activeUsablePos === -1) {
            return;
        }
        const nextPos =
            (activeUsablePos + offset + usableIndices.length) %
            usableIndices.length;
        const nextIndex = usableIndices[nextPos];
        if (nextIndex !== undefined) {
            setPreviewIndex(nextIndex);
        }
    };

    const gridColumnsClass =
        normalizedEntries.length === 1
            ? "grid-cols-1 max-w-xs"
            : normalizedEntries.length === 2
              ? "grid-cols-2 max-w-lg"
              : "grid-cols-2 sm:grid-cols-3";

    return (
        <div className={`space-y-2 ${className}`.trim()}>
            <p className="text-xs text-muted-foreground">
                {title} ({normalizedEntries.length})
            </p>

            <div className={`grid gap-3 ${gridColumnsClass}`}>
                {normalizedEntries.map((src, idx) => {
                    const usable = isUsableEmergencyImageSrc(src);
                    const stateKey = getAttemptKey(idx, src);
                    const status = loadStates[stateKey] ?? "loading";
                    const isTileRetrying = retryingIndex === idx;
                    const tileRetryError = retryErrors[idx];
                    const hasFailed = !usable || status === "error";

                    if (hasFailed) {
                        return (
                            <div
                                key={`${idx}-${src}`}
                                className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-lg border border-border bg-muted/30 p-3 text-center"
                            >
                                {isTileRetrying ? (
                                    <Loader2 className="size-5 shrink-0 animate-spin text-primary" />
                                ) : (
                                    <ImageOff className="size-5 shrink-0 text-muted-foreground" />
                                )}
                                <span className="text-xs text-muted-foreground">
                                    {isTileRetrying
                                        ? "Refreshing photo…"
                                        : tileRetryError || "Photo unavailable"}
                                </span>
                                {onRetry && (
                                    <button
                                        type="button"
                                        disabled={retryingIndex !== null}
                                        onClick={() => void handleRetryTile(idx)}
                                        className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-muted transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <RefreshCw
                                            className={`size-3 ${isTileRetrying ? "animate-spin" : ""}`}
                                        />
                                        {isTileRetrying ? "Retrying…" : "Retry"}
                                    </button>
                                )}
                            </div>
                        );
                    }

                    return (
                        <button
                            key={stateKey}
                            type="button"
                            onClick={() => setPreviewIndex(idx)}
                            aria-label={`View ${altPrefix} ${idx + 1}`}
                            className="group relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-muted/30 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            {status === "loading" && (
                                <div
                                    aria-hidden="true"
                                    className="absolute inset-0 flex items-center justify-center bg-muted/40 animate-pulse"
                                >
                                    <Loader2 className="size-5 animate-spin text-muted-foreground" />
                                </div>
                            )}

                            <img
                                src={src}
                                alt={`${altPrefix} ${idx + 1}`}
                                ref={(el) => {
                                    if (
                                        el &&
                                        el.complete &&
                                        el.naturalWidth > 0 &&
                                        status === "loading"
                                    ) {
                                        queueMicrotask(() => {
                                            setLoadStates((prev) =>
                                                prev[stateKey] === "loaded"
                                                    ? prev
                                                    : {
                                                          ...prev,
                                                          [stateKey]: "loaded",
                                                      }
                                            );
                                        });
                                    }
                                }}
                                onLoad={() =>
                                    setLoadStates((prev) =>
                                        prev[stateKey] === "loaded"
                                            ? prev
                                            : { ...prev, [stateKey]: "loaded" }
                                    )
                                }
                                onError={() =>
                                    setLoadStates((prev) =>
                                        prev[stateKey] === "error"
                                            ? prev
                                            : { ...prev, [stateKey]: "error" }
                                    )
                                }
                                className="relative z-10 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                            />

                            <span className="pointer-events-none absolute right-2 bottom-2 z-20 inline-flex items-center gap-1 rounded-md border border-border/80 bg-background/80 px-1.5 py-0.5 text-[10px] font-medium text-foreground opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                                <Maximize2 className="size-3" />
                                Preview
                            </span>
                        </button>
                    );
                })}
            </div>

            <Dialog
                open={previewIndex !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setPreviewIndex(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-3xl border-border bg-card text-foreground">
                    <DialogHeader>
                        <DialogTitle>
                            {altPrefix}
                            {previewIndex !== null
                                ? ` ${previewIndex + 1} of ${normalizedEntries.length}`
                                : ""}
                        </DialogTitle>
                        <DialogDescription>
                            Submitted emergency assistance issue photo
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/20 p-2">
                        {canPreviewActive && activeSrc && activeStateKey ? (
                            <img
                                src={activeSrc}
                                alt={`${altPrefix} ${(previewIndex ?? 0) + 1}`}
                                onError={() => {
                                    setLoadStates((prev) => ({
                                        ...prev,
                                        [activeStateKey]: "error",
                                    }));
                                }}
                                className="max-h-[70vh] w-auto max-w-full rounded object-contain"
                            />
                        ) : (
                            <div className="flex flex-col items-center gap-2 p-6 text-center text-muted-foreground">
                                <ImageOff className="size-7" />
                                <p className="text-sm font-medium text-foreground">
                                    Photo could not be loaded
                                </p>
                                <p className="text-xs">
                                    {(previewIndex !== null &&
                                        retryErrors[previewIndex]) ||
                                        "The viewing link may have expired or is unavailable."}
                                </p>
                                {onRetry && previewIndex !== null && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={retryingIndex !== null}
                                        onClick={() =>
                                            void handleRetryTile(previewIndex)
                                        }
                                        className="mt-1 gap-1.5"
                                    >
                                        <RefreshCw
                                            className={`size-3.5 ${
                                                retryingIndex === previewIndex
                                                    ? "animate-spin"
                                                    : ""
                                            }`}
                                        />
                                        {retryingIndex === previewIndex
                                            ? "Refreshing…"
                                            : "Refresh Link"}
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>

                    <DialogFooter className="flex-wrap items-center justify-between gap-2 sm:justify-between">
                        <div className="flex items-center gap-2">
                            {usableIndices.length > 1 && (
                                <>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => goToRelativeUsable(-1)}
                                        className="gap-1"
                                    >
                                        <ChevronLeft className="size-4" />
                                        Previous
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => goToRelativeUsable(1)}
                                        className="gap-1"
                                    >
                                        Next
                                        <ChevronRight className="size-4" />
                                    </Button>
                                </>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {canPreviewActive && activeSrc && (
                                <a
                                    href={activeSrc}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                                >
                                    <ExternalLink className="size-3.5" />
                                    Open in New Tab
                                </a>
                            )}

                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setPreviewIndex(null)}
                            >
                                Close
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
