import { Star } from "lucide-react";
import { STAR_VALUES, type RatingDistribution } from "@/types/review";

interface RatingDistributionBarsProps {
    distribution: RatingDistribution;
    totalRatings: number;
}

const DESCENDING_STARS = [...STAR_VALUES].reverse();

export function RatingDistributionBars({
    distribution,
    totalRatings,
}: RatingDistributionBarsProps) {
    return (
        <div className="space-y-2" aria-label="Rating breakdown">
            {DESCENDING_STARS.map((star) => {
                const count = distribution[star] ?? 0;
                const percent =
                    totalRatings > 0
                        ? Math.round((count / totalRatings) * 100)
                        : 0;

                return (
                    <div
                        key={star}
                        className="grid grid-cols-[2.75rem_1fr_3.5rem] items-center gap-2.5 text-xs"
                    >
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                            {star}
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        </span>

                        <div
                            role="progressbar"
                            aria-label={`${star} star ratings`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={percent}
                            className="h-2 w-full overflow-hidden rounded-full bg-muted"
                        >
                            <div
                                className="h-full rounded-full bg-amber-400 transition-all duration-300"
                                style={{ width: `${percent}%` }}
                            />
                        </div>

                        <span className="text-right font-mono text-[11px] text-muted-foreground">
                            {count} ({percent}%)
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

