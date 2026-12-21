import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Types } from "mongoose";

import { Media } from "../src/domain/User/entities/Media.js";
import type { IMediaRepository } from "../src/domain/repositories/IMediaRepository.js";
import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.js";
import { MEDIA_PLACEMENTS } from "../src/application/constants/mediaPlacements.js";
import {
    detectPublicMediaSignature,
    PUBLIC_MEDIA_MAX_IMAGE_BYTES,
} from "../src/application/services/PublicMediaValidationService.js";
import { UploadPublicMediaUseCase } from "../src/application/useCase/admin/UploadPublicMediaUseCase.js";
import { UpdateMediaUseCase } from "../src/application/useCase/admin/UpdateMediaUseCase.js";
import { ReplaceMediaUseCase } from "../src/application/useCase/admin/ReplaceMediaUseCase.js";
import { DeleteMediaUseCase } from "../src/application/useCase/admin/DeleteMediaUseCase.js";
import { GetPublicMediaUseCase } from "../src/application/useCase/media/GetPublicMediaUseCase.js";
import { ResourceConflictError } from "../src/shared/errors/ResourceConflictError.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { AppError } from "../src/shared/errors/AppError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const MP4_BYTES = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
const PDF_BYTES = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const SVG_BYTES = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

function oid(): string {
    return new Types.ObjectId().toString();
}

class InMemoryMediaRepo implements IMediaRepository {
    public items = new Map<string, Media>();
    async create(media: Media) {
        if (media.isActive && media.slotKey && (await this.findActiveBySlot(media.slotKey))) {
            throw new ResourceConflictError("Duplicate active slot", "MEDIA_SLOT_ALREADY_ACTIVE");
        }
        const id = oid();
        const saved = new Media({
            id,
            originalName: media.originalName,
            fileKey: media.fileKey,
            mimeType: media.mimeType,
            mediaType: media.mediaType,
            size: media.size,
            section: media.section,
            page: media.page,
            slotKey: media.slotKey,
            altText: media.altText,
            isActive: media.isActive,
            uploadedBy: media.uploadedBy,
            version: media.version,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        this.items.set(id, saved);
        return saved;
    }
    async findById(id: string) { return this.items.get(id) ?? null; }
    async findAll() { return [...this.items.values()]; }
    async findActivePublic(filter?: Parameters<IMediaRepository["findActivePublic"]>[0]) {
        return [...this.items.values()].filter(
            (m) =>
                m.isActive &&
                Boolean(m.page) &&
                Boolean(m.slotKey) &&
                (!filter?.page || m.page === filter.page) &&
                (!filter?.section || m.section === filter.section)
        );
    }
    async findActiveBySlot(slotKey: string) {
        return [...this.items.values()].find((m) => m.isActive && m.slotKey === slotKey) ?? null;
    }
    async updateWithVersion(input: Parameters<IMediaRepository["updateWithVersion"]>[0]) {
        const cur = this.items.get(input.id);
        if (!cur || cur.version !== input.expectedVersion) return null;
        const updated = new Media({
            id: cur.id,
            originalName: cur.originalName,
            fileKey: cur.fileKey,
            mimeType: cur.mimeType,
            mediaType: cur.mediaType,
            size: cur.size,
            section: input.section ?? cur.section,
            page: input.page ?? cur.page,
            slotKey: input.slotKey ?? cur.slotKey,
            altText: input.altText ?? cur.altText,
            isActive: input.isActive ?? cur.isActive,
            uploadedBy: cur.uploadedBy,
            version: cur.version + 1,
            createdAt: cur.createdAt,
            updatedAt: new Date(),
        });
        this.items.set(cur.id!, updated);
        return updated;
    }
    async replaceFileWithVersion(input: Parameters<IMediaRepository["replaceFileWithVersion"]>[0]) {
        const cur = this.items.get(input.id);
        if (!cur || cur.version !== input.expectedVersion) return null;
        const updated = new Media({
            id: cur.id,
            originalName: input.originalName,
            fileKey: input.fileKey,
            mimeType: input.mimeType,
            mediaType: input.mediaType,
            size: input.size,
            section: input.section ?? cur.section,
            page: input.page ?? cur.page,
            slotKey: input.slotKey ?? cur.slotKey,
            altText: input.altText ?? cur.altText,
            isActive: cur.isActive,
            uploadedBy: input.uploadedBy,
            version: cur.version + 1,
            createdAt: cur.createdAt,
            updatedAt: new Date(),
        });
        this.items.set(cur.id!, updated);
        return updated;
    }
    async countByFileKey(fileKey: string) {
        return [...this.items.values()].filter((m) => m.fileKey === fileKey).length;
    }
    async delete(id: string) {
        this.items.delete(id);
    }
}

class MockStorage implements IFileStorageService {
    public objects = new Set<string>();
    public failUpload = false;
    private seq = 1;
    async upload(_buf: Buffer, folder: string) {
        if (this.failUpload) throw new Error("S3 down");
        const key = `${folder}/mock_${this.seq++}`;
        this.objects.add(key);
        return key;
    }
    async uploadPublicMedia(_buf: Buffer, folder: string, _mime: string, ext: string) {
        if (this.failUpload) throw new Error("S3 down");
        const key = `${folder}/uuid_${this.seq++}${ext}`;
        this.objects.add(key);
        return key;
    }
    async getUrl(fileKey: string) {
        return `https://signed.example/${fileKey}?sig=1`;
    }
    async getSignedUrlWithMetadata(fileKey: string, expiresInSeconds = 3600) {
        return {
            url: `https://signed.example/${fileKey}?sig=1`,
            expiresInSeconds,
            expiresAt: "2099-01-01T00:00:00.000Z",
        };
    }
    async delete(fileKey: string) {
        this.objects.delete(fileKey);
    }
}

test("Media placements registry defines all 19 placements and magic-byte detector validates formats strictly", () => {
    assert.equal(MEDIA_PLACEMENTS.length, 19);
    assert.equal(detectPublicMediaSignature(JPEG_BYTES), "image/jpeg");
    assert.equal(detectPublicMediaSignature(PNG_BYTES), "image/png");
    assert.equal(detectPublicMediaSignature(MP4_BYTES), "video/mp4");
    assert.equal(detectPublicMediaSignature(PDF_BYTES), null);
    assert.equal(detectPublicMediaSignature(SVG_BYTES), null);
});

test("Upload, active uniqueness, replacement, deactivation, reactivation, public privacy filtering, and safe delete", async () => {
    const repo = new InMemoryMediaRepo();
    const storage = new MockStorage();

    const uploadUC = new UploadPublicMediaUseCase(repo, storage);
    const updateUC = new UpdateMediaUseCase(repo, storage);
    const replaceUC = new ReplaceMediaUseCase(repo, storage);
    const deleteUC = new DeleteMediaUseCase(repo, storage);
    const publicUC = new GetPublicMediaUseCase(repo, storage);

    // Reject spoofed PDF masquerading as JPEG
    await assert.rejects(
        () =>
            uploadUC.execute({
                buffer: PDF_BYTES,
                originalName: "fake.jpg",
                mimeType: "image/jpeg",
                size: PDF_BYTES.length,
                slotKey: "login-hero-background",
                uploadedBy: "admin_1",
            }),
        AppError
    );

    // Reject oversized image (>5 MB)
    const oversized = Buffer.concat([JPEG_BYTES, Buffer.alloc(PUBLIC_MEDIA_MAX_IMAGE_BYTES + 10)]);
    await assert.rejects(
        () =>
            uploadUC.execute({
                buffer: oversized,
                originalName: "big.jpg",
                mimeType: "image/jpeg",
                size: oversized.length,
                slotKey: "login-hero-background",
                uploadedBy: "admin_1",
            }),
        AppError
    );

    // Reject MP4 video in image-only slot
    await assert.rejects(
        () =>
            uploadUC.execute({
                buffer: MP4_BYTES,
                originalName: "clip.mp4",
                mimeType: "video/mp4",
                size: MP4_BYTES.length,
                slotKey: "landing-service-emergency-assist",
                uploadedBy: "admin_1",
            }),
        BadRequest
    );

    // Upload MP4 to login-hero-background
    const uploadedLoginVideo = await uploadUC.execute({
        buffer: MP4_BYTES,
        originalName: "login-bg.mp4",
        mimeType: "video/mp4",
        size: MP4_BYTES.length,
        slotKey: "login-hero-background",
        altText: "",
        uploadedBy: "admin_1",
    });
    assert.equal(uploadedLoginVideo.mediaType, "video");
    assert.equal(uploadedLoginVideo.isActive, true);
    assert.ok(uploadedLoginVideo.fileKey.endsWith(".mp4"));

    // Duplicate upload to same occupied placement returns conflict
    await assert.rejects(
        () =>
            uploadUC.execute({
                buffer: JPEG_BYTES,
                originalName: "second.jpg",
                mimeType: "image/jpeg",
                size: JPEG_BYTES.length,
                slotKey: "login-hero-background",
                uploadedBy: "admin_1",
            }),
        ResourceConflictError
    );

    // Legacy record without page/slotKey must not leak publicly
    await repo.create(
        new Media({
            originalName: "legacy.jpg",
            fileKey: "landing/hero/legacy",
            mimeType: "image/jpeg",
            mediaType: "image",
            size: 100,
            section: "hero",
            isActive: false,
        })
    );

    const publicLogin = await publicUC.execute({ page: "login" });
    assert.equal(publicLogin.length, 1);
    assert.equal(publicLogin[0]?.slotKey, "login-hero-background");
    assert.equal("uploadedBy" in publicLogin[0]!, false);
    assert.equal("fileKey" in publicLogin[0]!, false);

    // Replace Login video with JPG -> new key created, old S3 key cleaned up
    const oldKey = uploadedLoginVideo.fileKey;
    const replaced = await replaceUC.execute({
        id: uploadedLoginVideo.id!,
        buffer: JPEG_BYTES,
        originalName: "login-new.jpg",
        mimeType: "image/jpeg",
        size: JPEG_BYTES.length,
        uploadedBy: "admin_1",
        altText: "Updated Login Backdrop",
    });
    assert.equal(replaced.mediaType, "image");
    assert.equal(storage.objects.has(oldKey), false);
    assert.equal(storage.objects.has(replaced.fileKey), true);

    // Deactivate hides from public API while preserving S3 object
    await updateUC.execute({ id: replaced.id!, isActive: false });
    assert.equal((await publicUC.execute({ page: "login" })).length, 0);
    assert.equal(storage.objects.has(replaced.fileKey), true);

    // Reactivate restores public visibility
    await updateUC.execute({ id: replaced.id!, isActive: true });
    assert.equal((await publicUC.execute({ page: "login" })).length, 1);

    // Delete removes DB record and S3 object
    await deleteUC.execute(replaced.id!);
    assert.equal(await repo.findById(replaced.id!), null);
    assert.equal(storage.objects.has(replaced.fileKey), false);
});

test("Route security audit: public GET /api/media is unauthenticated while /api/admin/media routes require Admin entitlement", () => {
    const mediaRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/mediaRoutes.ts"),
        "utf8"
    );
    assert.match(mediaRoutesSrc, /handleGetPublic/);

    const adminRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/adminRoutes.ts"),
        "utf8"
    );
    assert.match(adminRoutesSrc, /authorizeRoles\('admin'\),\s*adminEntitlement/);
});
