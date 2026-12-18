import type React from "react";
import { Star } from "lucide-react";
import { STAR_VALUES, type StarValue } from "@/types/review";

interface StarRatingInputProps {
    value: StarValue | 0;
    onChange: (rating: StarValue) => void;
    disabled?: boolean;
    id?: string;
    label?: string;
}

const STAR_DESCRIPTIONS: Record<StarValue, string> = {
    1: "1 star - Very poor",
    2: "2 stars - Poor",
    3: "3 stars - Average",
    4: "4 stars - Good",
    5: "5 stars - Excellent",
};

export function StarRatingInput({
    value,
    onChange,
    disabled = false,
    id = "service-rating-input",
    label = "Service rating",
}: StarRatingInputProps) {
    const handleKeyDown = (
        event: React.KeyboardEvent<HTMLButtonElement>,
        currentStar: StarValue
    ) => {
        if (disabled) return;
        if (event.key === "ArrowRight" || event.key === "ArrowUp") {
            event.preventDefault();
            const next = Math.min(5, currentStar + 1) as StarValue;
            onChange(next);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
            event.preventDefault();
            const prev = Math.max(1, currentStar - 1) as StarValue;
            onChange(prev);
        }
    };

    return (
        <div
            id={id}
            role="radiogroup"
            aria-label={label}
            className="flex flex-wrap items-center gap-2"
        >
            {STAR_VALUES.map((star) => {
                const isSelected = value === star;
                const isFilled = value >= star;
                return (
                    <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-label={STAR_DESCRIPTIONS[star]}
                        disabled={disabled}
                        onClick={() => onChange(star)}
                        onKeyDown={(e) => handleKeyDown(e, star)}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                            isFilled
                                ? "border-amber-400/50 bg-amber-400/10 text-amber-400"
                                : "border-border bg-secondary/40 text-muted-foreground hover:border-amber-400/40 hover:text-amber-300"
                        }`}
                    >
                        <Star
                            className={`h-5 w-5 ${isFilled ? "fill-amber-400 text-amber-400" : ""}`}
                        />
                    </button>
                );
            })}
            {value !== 0 && (
                <span className="ml-1 text-xs font-semibold text-foreground">
                    {STAR_DESCRIPTIONS[value]}
                </span>
            )}
        </div>
    );
}
