import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let vite: ViteDevServer;
let isUsableEmergencyImageSrc: (src: unknown) => boolean;
let EmergencyIssuePhotoGallery: React.FC<{
    images?: ReadonlyArray<string | null | undefined> | null;
    title?: string;
    altPrefix?: string;
    loading?: boolean;
    onRetry?: () => void;
    className?: string;
}>;

test.before(async () => {
    (globalThis as Record<string, unknown>).window = {
        location: { href: "http://localhost:5173" },
    };

    vite = await createServer({
        configFile: false,
        root: frontendRoot,
        resolve: {
            alias: {
                "@": path.resolve(frontendRoot, "src"),
            },
        },
        server: { middlewareMode: true, watch: null, hmr: false },
        appType: "custom",
        optimizeDeps: { noDiscovery: true },
    });

    const [imageUtilMod, galleryMod] = await Promise.all([
        vite.ssrLoadModule("/src/utils/emergencyImage.ts"),
        vite.ssrLoadModule("/src/components/emergency/EmergencyIssuePhotoGallery.tsx"),
    ]);
    isUsableEmergencyImageSrc =
        imageUtilMod.isUsableEmergencyImageSrc as typeof isUsableEmergencyImageSrc;
    EmergencyIssuePhotoGallery =
        galleryMod.EmergencyIssuePhotoGallery as typeof EmergencyIssuePhotoGallery;
});

test.after(async () => {
    if (vite) {
        await vite.close();
    }
});

test("isUsableEmergencyImageSrc validates URLs and rejects raw S3 keys or unsafe schemes", () => {
    assert.equal(
        isUsableEmergencyImageSrc("https://bucket.s3.amazonaws.com/roadassist/emergency-issue/1.jpg?X-Amz-Signature=abc"),
        true
    );
    assert.equal(isUsableEmergencyImageSrc("http://localhost:9000/test.png"), true);
    assert.equal(isUsableEmergencyImageSrc("blob:http://localhost:5173/123"), true);
    assert.equal(isUsableEmergencyImageSrc("data:image/png;base64,AAAA"), true);

    assert.equal(isUsableEmergencyImageSrc("roadassist/emergency-issue/69d/1770000"), false);
    assert.equal(isUsableEmergencyImageSrc("javascript:alert(1)"), false);
    assert.equal(isUsableEmergencyImageSrc("   "), false);
    assert.equal(isUsableEmergencyImageSrc(null), false);
    assert.equal(isUsableEmergencyImageSrc(undefined), false);
});

test("EmergencyIssuePhotoGallery renders valid multiple photos, loading state, and safe fallbacks without broken img elements", () => {
    const emptyMarkup = renderToStaticMarkup(
        React.createElement(EmergencyIssuePhotoGallery, { images: [] })
    );
    assert.equal(emptyMarkup, "");

    const loadingMarkup = renderToStaticMarkup(
        React.createElement(EmergencyIssuePhotoGallery, {
            images: [],
            loading: true,
        })
    );
    assert.match(loadingMarkup, /Loading photos/);

    const validGalleryMarkup = renderToStaticMarkup(
        React.createElement(EmergencyIssuePhotoGallery, {
            images: [
                "https://signed.example.com/photo1.jpg?expires=900",
                "https://signed.example.com/photo2.png?expires=900",
            ],
            title: "Issue Photos",
            altPrefix: "Emergency issue photo",
        })
    );
    assert.match(validGalleryMarkup, /Issue Photos \(2\)/);
    assert.match(
        validGalleryMarkup,
        /src="https:\/\/signed\.example\.com\/photo1\.jpg\?expires=900"/
    );
    assert.match(
        validGalleryMarkup,
        /src="https:\/\/signed\.example\.com\/photo2\.png\?expires=900"/
    );
    assert.match(validGalleryMarkup, /object-cover/);
    assert.match(validGalleryMarkup, /View Emergency issue photo 1/);

    const invalidOnlyMarkup = renderToStaticMarkup(
        React.createElement(EmergencyIssuePhotoGallery, {
            images: ["roadassist/emergency-issue/user1/raw-s3-key"],
            onRetry: () => undefined,
        })
    );
    assert.equal(invalidOnlyMarkup.includes("<img"), false);
    assert.match(invalidOnlyMarkup, /Photo unavailable/);
    assert.match(invalidOnlyMarkup, /Retry/);

    const mixedMarkup = renderToStaticMarkup(
        React.createElement(EmergencyIssuePhotoGallery, {
            images: [
                "https://signed.example.com/valid.jpg",
                "roadassist/emergency-issue/raw-key-fallback",
            ],
        })
    );
    assert.match(mixedMarkup, /Issue Photos \(2\)/);
    assert.match(mixedMarkup, /src="https:\/\/signed\.example\.com\/valid\.jpg"/);
    assert.match(mixedMarkup, /Photo unavailable/);
    assert.equal(
        mixedMarkup.includes('src="roadassist/emergency-issue/raw-key-fallback"'),
        false
    );
});

test("User, Mechanic, and Admin emergency detail views use EmergencyIssuePhotoGallery with async retry handlers", () => {
    const expectedHandlers = [
        {
            relPath: "src/pages/user/EmergencyRequestStatusPage.tsx",
            pattern: "onRetry={retryIssueImages}",
        },
        {
            relPath: "src/pages/mechanic/MechanicAcceptedRequestPage.tsx",
            pattern: "onRetry={retryCustomerPhotos}",
        },
        {
            relPath: "src/pages/admin/AdminJobDetailsPage.tsx",
            pattern: "adminJobService.getJobDetails",
        },
    ];

    for (const { relPath, pattern } of expectedHandlers) {
        const source = fs.readFileSync(path.resolve(frontendRoot, relPath), "utf8");
        assert.equal(
            source.includes("EmergencyIssuePhotoGallery"),
            true,
            `${relPath} must use EmergencyIssuePhotoGallery`
        );
        assert.equal(
            source.includes(pattern),
            true,
            `${relPath} must wire genuine async retry handler (${pattern})`
        );
    }

    const gallerySource = fs.readFileSync(
        path.resolve(frontendRoot, "src/components/emergency/EmergencyIssuePhotoGallery.tsx"),
        "utf8"
    );
    assert.equal(gallerySource.includes("handleRetryTile"), true);
    assert.equal(gallerySource.includes("setRetryAttempts"), true);
    assert.equal(gallerySource.includes("Unable to refresh photo link"), true);
});
