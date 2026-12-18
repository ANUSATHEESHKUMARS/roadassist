import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer, type ViteDevServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let StarRatingInput: typeof import("../src/components/review/StarRatingInput.js")["StarRatingInput"];
let StarRatingDisplay: typeof import("../src/components/review/StarRatingDisplay.js")["StarRatingDisplay"];
let RatingDistributionBars: typeof import("../src/components/review/RatingDistributionBars.js")["RatingDistributionBars"];
let ReviewCard: typeof import("../src/components/review/ReviewCard.js")["ReviewCard"];
let ReviewPaginationBar: typeof import("../src/components/review/ReviewPaginationBar.js")["ReviewPaginationBar"];
let MechanicCard: typeof import("../src/components/booking/MechanicCard.js")["MechanicCard"];
let MechanicDiscoveryList: typeof import("../src/components/booking/MechanicDiscoveryList.js")["MechanicDiscoveryList"];

test.before(async () => {
    (globalThis as Record<string, unknown>).window = {
        location: { href: "http://localhost:5173", origin: "http://localhost:5173" },
    };

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: {
                "@": path.resolve(frontendRoot, "src"),
            },
        },
        server: { middlewareMode: true, watch: null, hmr: false, ws: false },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
        ssr: {
            external: ["react", "react-dom", "react-dom/server", "react-router-dom", "lucide-react"],
        },
    });

    const [
        inputMod,
        displayMod,
        distMod,
        cardMod,
        pageBarMod,
        mechCardMod,
        discListMod,
    ] = await Promise.all([
        vite.ssrLoadModule("/src/components/review/StarRatingInput.tsx"),
        vite.ssrLoadModule("/src/components/review/StarRatingDisplay.tsx"),
        vite.ssrLoadModule("/src/components/review/RatingDistributionBars.tsx"),
        vite.ssrLoadModule("/src/components/review/ReviewCard.tsx"),
        vite.ssrLoadModule("/src/components/review/ReviewPaginationBar.tsx"),
        vite.ssrLoadModule("/src/components/booking/MechanicCard.tsx"),
        vite.ssrLoadModule("/src/components/booking/MechanicDiscoveryList.tsx"),
    ]);

    StarRatingInput = inputMod.StarRatingInput;
    StarRatingDisplay = displayMod.StarRatingDisplay;
    RatingDistributionBars = distMod.RatingDistributionBars;
    ReviewCard = cardMod.ReviewCard;
    ReviewPaginationBar = pageBarMod.ReviewPaginationBar;
    MechanicCard = mechCardMod.MechanicCard;
    MechanicDiscoveryList = discListMod.MechanicDiscoveryList;
});

test.after(async () => {
    await vite?.close();
});

test("StarRatingInput, StarRatingDisplay, and RatingDistributionBars render accessible markup and handle unrated zero state", () => {
    const inputHtml = renderToStaticMarkup(
        React.createElement(StarRatingInput, {
            value: 4,
            onChange: () => undefined,
        })
    );
    assert.match(inputHtml, /role="radiogroup"/);
    assert.match(inputHtml, /aria-checked="true"/);
    assert.match(inputHtml, /4 stars - Good/);

    const ratedHtml = renderToStaticMarkup(
        React.createElement(StarRatingDisplay, {
            averageRating: 4.9,
            totalRatings: 100,
            hasRatings: true,
        })
    );
    assert.match(ratedHtml, /4\.9/);
    assert.match(ratedHtml, /100 ratings/);

    // Must never show a fake 4-star rating for unrated mechanics
    const unratedHtml = renderToStaticMarkup(
        React.createElement(StarRatingDisplay, {
            averageRating: null,
            totalRatings: 0,
            hasRatings: false,
        })
    );
    assert.match(unratedHtml, /No ratings yet/);
    assert.doesNotMatch(unratedHtml, /4\.0/);

    const zeroDistHtml = renderToStaticMarkup(
        React.createElement(RatingDistributionBars, {
            distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
            totalRatings: 0,
        })
    );
    assert.doesNotMatch(zeroDistHtml, /NaN/);
    assert.match(zeroDistHtml, /0 \(0%\)/);

    const populatedDistHtml = renderToStaticMarkup(
        React.createElement(RatingDistributionBars, {
            distribution: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 3 },
            totalRatings: 4,
        })
    );
    assert.match(populatedDistHtml, /3 \(75%\)/);
    assert.match(populatedDistHtml, /1 \(25%\)/);
});

test("ReviewCard escapes XSS script strings safely, renders tags/edited state, and preserves reviewer privacy", () => {
    const html = renderToStaticMarkup(
        React.createElement(ReviewCard, {
            review: {
                id: "rev_1",
                mechanicId: "mech_1",
                reviewerDisplayName: "Rahul K.",
                serviceType: "scheduled",
                rating: 5,
                comment: '<script>alert("xss")</script> Accurate diagnosis!',
                feedbackTags: ["on_time", "accurate_diagnosis"],
                isEdited: true,
                editedAt: "2026-12-10T10:00:00.000Z",
                createdAt: "2026-12-09T10:00:00.000Z",
            },
            onReport: () => undefined,
        })
    );

    assert.match(html, /Rahul K\./);
    assert.match(html, /Edited/);
    assert.match(html, /On Time/);
    assert.match(html, /Accurate Diagnosis/);
    assert.match(html, /Report/);
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
});

test("MechanicCard and MechanicDiscoveryList render rated/unrated/rating-only states, 5 discovery sorts, and backend pagination", () => {
    const ratedCardHtml = renderToStaticMarkup(
        React.createElement(MechanicCard, {
            mechanic: {
                mechanicId: "mech_b",
                fullName: "Arjun Nair",
                workshopName: "Arjun Motors",
                distanceKm: 2.4,
                serviceRadiusKm: 15,
                morningStartTime: "09:00",
                morningEndTime: "13:00",
                afternoonStartTime: "14:00",
                afternoonEndTime: "18:00",
                experienceYears: 6,
                ratingSummary: {
                    averageRating: 4.9,
                    totalRatings: 100,
                    hasRatings: true,
                },
                recentReview: {
                    id: "rev_1",
                    reviewerDisplayName: "Rahul K.",
                    rating: 5,
                    comment: "Professional service and accurate diagnosis.",
                    createdAt: "2026-12-09T10:00:00.000Z",
                },
            },
            isSelected: false,
            onSelect: () => undefined,
            onViewReviews: () => undefined,
        })
    );

    assert.match(ratedCardHtml, /Arjun Motors/);
    assert.match(ratedCardHtml, /4\.9/);
    assert.match(ratedCardHtml, /100 ratings/);
    assert.match(ratedCardHtml, /Recent customer review/);
    assert.match(ratedCardHtml, /Rahul K\./);
    assert.match(ratedCardHtml, /View all reviews/);
    assert.match(ratedCardHtml, /Select Mechanic/);

    const ratingOnlyCardHtml = renderToStaticMarkup(
        React.createElement(MechanicCard, {
            mechanic: {
                mechanicId: "mech_rating_only",
                fullName: "Dev Workshop",
                distanceKm: 1.5,
                serviceRadiusKm: 10,
                morningStartTime: "09:00",
                morningEndTime: "13:00",
                afternoonStartTime: "14:00",
                afternoonEndTime: "18:00",
                ratingSummary: {
                    averageRating: 4.5,
                    totalRatings: 2,
                    hasRatings: true,
                },
                recentReview: null,
            },
            isSelected: false,
            onSelect: () => undefined,
            onViewReviews: () => undefined,
        })
    );
    assert.match(ratingOnlyCardHtml, /4\.5/);
    assert.doesNotMatch(ratingOnlyCardHtml, /Recent customer review/);

    const unratedCardHtml = renderToStaticMarkup(
        React.createElement(MechanicCard, {
            mechanic: {
                mechanicId: "mech_new",
                fullName: "Fresh Garage",
                distanceKm: 3.0,
                serviceRadiusKm: 10,
                morningStartTime: "09:00",
                morningEndTime: "13:00",
                afternoonStartTime: "14:00",
                afternoonEndTime: "18:00",
                ratingSummary: {
                    averageRating: null,
                    totalRatings: 0,
                    hasRatings: false,
                },
                recentReview: null,
            },
            isSelected: true,
            onSelect: () => undefined,
            onViewReviews: () => undefined,
        })
    );
    assert.match(unratedCardHtml, /No ratings yet/);
    assert.doesNotMatch(unratedCardHtml, /4\.0/);

    const listHtml = renderToStaticMarkup(
        React.createElement(
            MemoryRouter,
            null,
            React.createElement(MechanicDiscoveryList, {
                discoveryResult: {
                    scheduledDate: "2026-12-25",
                    slot: "morning",
                    bookingAmount: 800,
                    currency: "INR",
                    mechanics: [
                        {
                            mechanicId: "mech_b",
                            fullName: "Arjun Nair",
                            workshopName: "Arjun Motors",
                            distanceKm: 2.4,
                            serviceRadiusKm: 15,
                            morningStartTime: "09:00",
                            morningEndTime: "13:00",
                            afternoonStartTime: "14:00",
                            afternoonEndTime: "18:00",
                            ratingSummary: {
                                averageRating: 4.9,
                                totalRatings: 100,
                                hasRatings: true,
                            },
                            recentReview: null,
                        },
                    ],
                    pagination: {
                        page: 2,
                        limit: 10,
                        total: 15,
                        totalPages: 2,
                        hasNextPage: false,
                        hasPrevPage: true,
                    },
                },
                selectedMechanic: null,
                sortBy: "recommended",
                isDiscovering: false,
                isReserving: false,
                error: null,
                onSelectMechanic: () => undefined,
                onViewReviews: () => undefined,
                onSortChange: () => undefined,
                onPageChange: () => undefined,
                onChangeSchedule: () => undefined,
                onChangeLocation: () => undefined,
                onRetryDiscover: () => undefined,
                onConfirmReservation: () => undefined,
            })
        )
    );

    assert.match(listHtml, /Recommended/);
    assert.match(listHtml, /Highest rated/);
    assert.match(listHtml, /Nearest/);
    assert.match(listHtml, /Most ratings/);
    assert.match(listHtml, /Experience/);
    assert.match(listHtml, /Page 2 of 2/);

    const emptyPagination = renderToStaticMarkup(
        React.createElement(ReviewPaginationBar, {
            pagination: {
                page: 1,
                limit: 10,
                total: 0,
                totalPages: 1,
                hasNextPage: false,
                hasPrevPage: false,
            },
            onPageChange: () => undefined,
        })
    );
    assert.equal(emptyPagination, "");
});

