import { Star } from "lucide-react";
import { STAR_VALUES } from "@/types/review";
import { formatAverageRating, formatRatingCountLabel } from "@/utils/reviewFormat";

interface StarRatingDisplayProps {
    averageRating: number | null;
    totalRatings?: number;
    hasRatings?: boolean;
    showCount?: boolean;
    size?: "sm" | "md" | "lg";
    className?: string;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", { icon: string; text: string }> = {
    sm: { icon: "h-3.5 w-3.5", text: "text-xs" },
    md: { icon: "h-4 w-4", text: "text-sm" },
    lg: { icon: "h-5 w-5", text: "text-base" },
};

export function StarRatingDisplay({
    averageRating,
    totalRatings = 0,
    hasRatings,
    showCount = true,
    size = "sm",
    className = "",
}: StarRatingDisplayProps) {
    const isRated =
        hasRatings !== undefined
            ? hasRatings && averageRating !== null
            : averageRating !== null && totalRatings > 0;
    const sizeCfg = SIZE_CLASSES[size];

    if (!isRated || averageRating === null) {
        return (
            <div className={`inline-flex items-center gap-1.5 text-muted-foreground ${sizeCfg.text} ${className}`}>
                <Star className={`${sizeCfg.icon} text-muted-foreground/50`} />
                <span className="font-medium">No ratings yet</span>
            </div>
        );
    }

    const clamped = Math.max(0, Math.min(5, averageRating));

    return (
        <div
            className={`inline-flex flex-wrap items-center gap-1.5 ${sizeCfg.text} ${className}`}
            aria-label={`Rated ${formatAverageRating(clamped)} out of 5 stars based on ${formatRatingCountLabel(totalRatings)}`}
        >
            <div className="inline-flex items-center gap-0.5" aria-hidden="true">
                {STAR_VALUES.map((star) => {
                    const fillPercent = Math.max(
                        0,
                        Math.min(100, (clamped - (star - 1)) * 100)
                    );
                    return (
                        <span key={star} className={`relative inline-block ${sizeCfg.icon}`}>
                            <Star className={`${sizeCfg.icon} text-muted-foreground/30`} />
                            {fillPercent > 0 && (
                                <span
                                    className="absolute inset-0 overflow-hidden"
                                    style={{ width: `${fillPercent}%` }}
                                >
                                    <Star className={`${sizeCfg.icon} fill-amber-400 text-amber-400`} />
                                </span>
                            )}
                        </span>
                    );
                })}
            </div>

            <span className="font-bold text-foreground">
                {formatAverageRating(clamped)}
            </span>

            {showCount && (
                <span className="text-muted-foreground">
                    ({formatRatingCountLabel(totalRatings)})
                </span>
            )}
        </div>
    );
}

