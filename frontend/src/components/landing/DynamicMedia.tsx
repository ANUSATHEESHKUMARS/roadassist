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
    onMediaError,
    fallback = null,
}) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const previousSrcRef = useRef<string | undefined>(src);
    const savedTimeRef = useRef<number>(0);
    const shouldResumeRef = useRef<boolean>(false);

    const [isLoaded, setIsLoaded] = useState(false);
    const [hasBrokenSrc, setHasBrokenSrc] = useState(false);
    const [isPaused, setIsPaused] = useState<boolean>(() =>
        autoPlay ? getPrefersReducedMotion() : true
    );

    // Sync pause state cleanly on src reset or reduced-motion toggle
    useEffect(() => {
        if (!src) {
            setHasBrokenSrc(false);
            setIsLoaded(false);
            return;
        }

        if (type === "video" && previousSrcRef.current && previousSrcRef.current !== src) {
            const video = videoRef.current;
            if (video) {
                savedTimeRef.current = Number.isFinite(video.currentTime)
                    ? video.currentTime
                    : 0;
                shouldResumeRef.current = !video.paused;
                setHasBrokenSrc(false);
                video.load();
            }
        } else {
            setHasBrokenSrc(false);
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
        setHasBrokenSrc(true);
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
        setIsLoaded(true);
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
                        onLoadedData={() => setIsLoaded(true)}
                        onError={handleError}
                        className={className}
                    >
                        <source src={src} type={mimeType || "video/mp4"} />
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
                    src={src}
                    alt={alt}
                    loading="lazy"
                    onLoad={() => setIsLoaded(true)}
                    onError={handleError}
                    className={className}
                />
            )}
        </div>
    );
};
