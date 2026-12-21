import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { MediaType } from "@/types/media";

interface DynamicMediaProps {
    type: MediaType;
    src?: string;
    mimeType?: string;
    poster?: string;
    alt?: string;
    className?: string;
    containerClassName?: string;
    autoPlay?: boolean;
    loop?: boolean;
    muted?: boolean;
    controls?: boolean;
    showMotionToggle?: boolean;
    loading?: "lazy" | "eager";
    onMediaError?: () => void;
    fallback?: React.ReactNode;
}

function getPrefersReducedMotion(): boolean {
    if (
        typeof window === "undefined" ||
        typeof window.matchMedia !== "function"
    ) {
        return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const DynamicMedia: React.FC<DynamicMediaProps> = ({
    type,
    src,
    mimeType,
    poster,
    alt = "",
    className = "w-full h-full object-cover",
    containerClassName = "relative w-full h-full overflow-hidden",
    autoPlay = true,
    loop = true,
    muted = true,
    controls = false,
    showMotionToggle = false,
    loading = "lazy",
    onMediaError,
    fallback = null,
}) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const previousSrcRef = useRef<string | undefined>(src);
    const savedTimeRef = useRef<number>(0);
    const shouldResumeRef = useRef<boolean>(false);

    const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
    const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
    const [isPaused, setIsPaused] = useState<boolean>(() =>
        autoPlay ? getPrefersReducedMotion() : true
    );

    const isLoaded = Boolean(src) && loadedSrc === src;
    const hasBrokenSrc = Boolean(src) && brokenSrc === src;

    // Sync load/broken state cleanly on src change and cached images
    useEffect(() => {
        if (!src) {
            previousSrcRef.current = src;
            return;
        }

        if (type === "image") {
            const frameId = requestAnimationFrame(() => {
                if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
                    setLoadedSrc(src);
                }
            });
            previousSrcRef.current = src;
            return () => cancelAnimationFrame(frameId);
        }

        if (previousSrcRef.current && previousSrcRef.current !== src) {
            const video = videoRef.current;
            if (video) {
                savedTimeRef.current = Number.isFinite(video.currentTime)
                    ? video.currentTime
                    : 0;
                shouldResumeRef.current = !video.paused;
                video.load();
            }
        }

        previousSrcRef.current = src;
    }, [src, type]);

    useEffect(() => {
        if (type !== "video" || !videoRef.current || !autoPlay) {
            return;
        }

        const video = videoRef.current;
        if (isPaused) {
            video.pause();
        } else {
            const playPromise = video.play();
            if (playPromise && typeof playPromise.catch === "function") {
                playPromise.catch(() => {
                    setIsPaused(true);
                });
            }
        }
    }, [autoPlay, isPaused, type]);

    if (!src || hasBrokenSrc) {
        return <>{fallback}</>;
    }

    const handleError = () => {
        if (src) {
            setBrokenSrc(src);
        }
        onMediaError?.();
    };

    const handleVideoLoadedMetadata = () => {
        const video = videoRef.current;
        if (!video) return;

        if (savedTimeRef.current > 0 && Number.isFinite(video.duration)) {
            video.currentTime = Math.min(savedTimeRef.current, video.duration);
            savedTimeRef.current = 0;
        }

        if (shouldResumeRef.current && !isPaused) {
            shouldResumeRef.current = false;
            const playPromise = video.play();
            if (playPromise && typeof playPromise.catch === "function") {
                playPromise.catch(() => undefined);
            }
        }
        if (src) {
            setLoadedSrc(src);
        }
    };

    const markLoaded = () => {
        if (src) {
            setLoadedSrc(src);
        }
    };

    return (
        <div className={containerClassName}>
            {!isLoaded && (
                <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-secondary/40 transition-opacity duration-300"
                />
            )}

            {type === "video" ? (
                <>
                    <video
                        ref={videoRef}
                        poster={poster || undefined}
                        autoPlay={autoPlay && !getPrefersReducedMotion()}
                        loop={loop}
                        muted={muted}
                        controls={controls}
                        playsInline
                        preload="metadata"
                        aria-label={alt || undefined}
                        aria-hidden={alt === "" ? true : undefined}
                        onLoadedMetadata={handleVideoLoadedMetadata}
                        onLoadedData={markLoaded}
                        onCanPlay={markLoaded}
                        onError={handleError}
                        className={className}
                    >
                        <source
                            src={src}
                            type={mimeType || "video/mp4"}
                            onError={handleError}
                        />
                    </video>

                    {showMotionToggle && (
                        <button
                            type="button"
                            onClick={() => setIsPaused((prev) => !prev)}
                            aria-label={
                                isPaused
                                    ? "Play background video"
                                    : "Pause background video"
                            }
                            className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/80 backdrop-blur-sm px-2.5 py-1.5 text-[11px] font-medium text-foreground hover:bg-background transition-colors cursor-pointer"
                        >
                            {isPaused ? (
                                <>
                                    <Play className="h-3 w-3" />
                                    <span>Play</span>
                                </>
                            ) : (
                                <>
                                    <Pause className="h-3 w-3" />
                                    <span>Pause</span>
                                </>
                            )}
                        </button>
                    )}
                </>
            ) : (
                <img
                    ref={imgRef}
                    src={src}
                    alt={alt}
                    loading={loading}
                    onLoad={markLoaded}
                    onError={handleError}
                    className={className}
                />
            )}
        </div>
    );
};
