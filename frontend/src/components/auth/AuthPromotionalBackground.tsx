import React from "react";
import { DynamicMedia } from "@/components/landing/DynamicMedia";
import type { PublicMediaResponseData } from "@/types/media";

interface AuthPromotionalBackgroundProps {
    media?: PublicMediaResponseData;
    onMediaError?: () => void;
    overlayVariant?: "login" | "register";
}

export const AuthPromotionalBackground: React.FC<AuthPromotionalBackgroundProps> = ({
    media,
    onMediaError,
    overlayVariant = "login",
}) => {
    return (
        <>
            <div className="fixed inset-0 z-0 overflow-hidden bg-[#060709] pointer-events-none">
                {media ? (
                    <DynamicMedia
                        type={media.mediaType}
                        src={media.url}
                        mimeType={media.mimeType}
                        alt={media.altText ?? ""}
                        loading="eager"
                        onMediaError={onMediaError}
                        className="h-full w-full object-cover scale-105"
                        containerClassName="h-full w-full relative"
                        fallback={
                            <div className="h-full w-full bg-[radial-gradient(circle_at_25%_30%,rgba(255,59,48,0.14),transparent_55%),linear-gradient(135deg,#0d0e12_0%,#060709_100%)]" />
                        }
                    />
                ) : (
                    <div className="h-full w-full bg-[radial-gradient(circle_at_25%_30%,rgba(255,59,48,0.14),transparent_55%),linear-gradient(135deg,#0d0e12_0%,#060709_100%)]" />
                )}
            </div>

            {overlayVariant === "login" ? (
                <>
                    <div className="fixed inset-0 bg-gradient-to-r from-[#060709]/85 via-[#060709]/65 to-[#060709]/85 lg:from-[#060709]/80 lg:via-[#060709]/55 lg:to-[#060709]/85 pointer-events-none z-0" />
                    <div className="fixed inset-0 bg-[radial-gradient(circle_at_20%_35%,rgba(255,59,48,0.12),transparent_50%)] pointer-events-none z-0" />
                </>
            ) : (
                <>
                    <div className="fixed inset-0 bg-[#060709]/75 backdrop-blur-[2px] pointer-events-none z-0" />
                    <div className="fixed inset-0 bg-gradient-to-t from-[#060709] via-[#060709]/50 to-transparent pointer-events-none z-0" />
                </>
            )}
        </>
    );
};

