import {
    CopyObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
    GetObjectTaggingCommand,
    HeadObjectCommand,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type {
    IFileStorageService,
    ObjectSecurityMetadata,
    SignedAttachmentUrlParams,
    UploadedPrivateObjectResult,
} from "../../../application/contracts/IFileStorageService.js";
import { s3Config } from "./s3.Config.js";

function sanitizeAttachmentFilename(rawName: string): string {
    const cleaned = rawName.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    return cleaned || "identity-document";
}

function normalizeETag(rawETag: string | undefined): string | undefined {
    if (!rawETag) return undefined;
    const stripped = rawETag.replace(/^"+|"+$/g, "").trim();
    return stripped || undefined;
}

export class S3StorageService implements IFileStorageService {
    private readonly s3Client: S3Client;

    constructor() {
        this.s3Client = new S3Client({
            region: s3Config.region,
            credentials: {
                accessKeyId: s3Config.accessKeyId,
                secretAccessKey: s3Config.secretAccessKey,
            },
        });
    }

    async upload(
        file: Buffer,
        folder: string,
        contentType: string
    ): Promise<string> {
        const key = `${folder}/${Date.now()}`;

        const command = new PutObjectCommand({
            Bucket: s3Config.bucketName,
            Key: key,
            Body: file,
            ContentType: contentType,
            ContentDisposition: "inline",
        });

        await this.s3Client.send(command);

        return key;
    }

    async uploadPrivateAttachment(
        file: Buffer,
        folder: string,
        contentType: string,
        originalFileName: string
    ): Promise<UploadedPrivateObjectResult> {
        const key = `${folder}/${Date.now()}`;
        const safeName = sanitizeAttachmentFilename(originalFileName);

        const command = new PutObjectCommand({
            Bucket: s3Config.bucketName,
            Key: key,
            Body: file,
            ContentType: contentType,
            ContentDisposition: `attachment; filename="${safeName}"`,
            CacheControl: "no-store, no-cache, must-revalidate, private",
        });

        const result = await this.s3Client.send(command);

        const eTag = normalizeETag(result.ETag);
        return {
            storageKey: key,
            ...(result.VersionId ? { versionId: result.VersionId } : {}),
            ...(eTag ? { eTag } : {}),
        };
    }

    async getObjectSecurityState(
        fileKey: string,
        expectedVersionId?: string
    ): Promise<ObjectSecurityMetadata> {
        const headCommand = new HeadObjectCommand({
            Bucket: s3Config.bucketName,
            Key: fileKey,
            ...(expectedVersionId ? { VersionId: expectedVersionId } : {}),
        });
        const taggingCommand = new GetObjectTaggingCommand({
            Bucket: s3Config.bucketName,
            Key: fileKey,
            ...(expectedVersionId ? { VersionId: expectedVersionId } : {}),
        });

        const [headRes, tagRes] = await Promise.all([
            this.s3Client.send(headCommand),
            this.s3Client.send(taggingCommand),
        ]);

        const tags: Record<string, string> = {};
        for (const tag of tagRes.TagSet ?? []) {
            if (tag.Key && tag.Value !== undefined) {
                tags[tag.Key] = tag.Value;
            }
        }

        const eTag = normalizeETag(headRes.ETag);
        return {
            ...(headRes.VersionId ? { versionId: headRes.VersionId } : {}),
            ...(eTag ? { eTag } : {}),
            tags,
        };
    }

    async getSignedAttachmentUrl(
        params: SignedAttachmentUrlParams
    ): Promise<string> {
        const safeName = sanitizeAttachmentFilename(params.fileName);

        const command = new GetObjectCommand({
            Bucket: s3Config.bucketName,
            Key: params.fileKey,
            ...(params.versionId ? { VersionId: params.versionId } : {}),
            ResponseContentDisposition: `attachment; filename="${safeName}"`,
            ResponseContentType: params.contentType,
            ResponseCacheControl: "no-store, no-cache, must-revalidate, private",
        });

        return await getSignedUrl(this.s3Client, command, {
            expiresIn: params.expiresInSeconds,
        });
    }

    async copyObjectForRescan(
        fileKey: string
    ): Promise<UploadedPrivateObjectResult> {
        const encodedSource = `${s3Config.bucketName}/${encodeURIComponent(fileKey).replace(/%2F/g, "/")}`;
        const command = new CopyObjectCommand({
            Bucket: s3Config.bucketName,
            CopySource: encodedSource,
            Key: fileKey,
            MetadataDirective: "COPY",
            TaggingDirective: "REPLACE",
        });

        const result = await this.s3Client.send(command);
        const eTag = normalizeETag(result.CopyObjectResult?.ETag);
        return {
            storageKey: fileKey,
            ...(result.VersionId ? { versionId: result.VersionId } : {}),
            ...(eTag ? { eTag } : {}),
        };
    }

    async getUrl(fileKey: string, expiresInSeconds = 3600): Promise<string> {
        const command = new GetObjectCommand({
            Bucket: s3Config.bucketName,
            Key: fileKey,
        });

        return await getSignedUrl(this.s3Client, command, {
            expiresIn: expiresInSeconds,
        });
    }

    async delete(fileKey: string): Promise<void> {
        const command = new DeleteObjectCommand({
            Bucket: s3Config.bucketName,
            Key: fileKey,
        });

        await this.s3Client.send(command);
    }
}
