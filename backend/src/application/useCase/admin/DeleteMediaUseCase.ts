import type { IMediaRepository } from "../../../domain/repositories/IMediaRepository.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IFileStorageService } from "../../contracts/IFileStorageService.js";
import type { IDeleteMediaUseCase } from "../../interfaces/admin/IDeleteMediauseCase.js";

function isMissingStorageObjectError(error: unknown): boolean {
    if (!error || typeof error !== "object") {
        return false;
    }
    const maybeErr = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
    return (
        maybeErr.name === "NoSuchKey" ||
        maybeErr.Code === "NoSuchKey" ||
        maybeErr.$metadata?.httpStatusCode === 404
    );
}

export class DeleteMediaUseCase implements IDeleteMediaUseCase {
    constructor(
        private readonly mediaRepository: IMediaRepository,
        private readonly fileStorageService: IFileStorageService
    ) {}

    async execute(id: string): Promise<void> {
        const existing = await this.mediaRepository.findById(id);
        if (!existing) {
            throw new NotfoundError("Media not found", "MEDIA_NOT_FOUND");
        }

        if (existing.fileKey.startsWith("mechanics/")) {
            throw new BadRequest(
                "Private mechanic media cannot be deleted via Admin promotional media",
                "PRIVATE_MEDIA_DELETE_FORBIDDEN"
            );
        }

        await this.mediaRepository.delete(id);

        const remainingRefs = await this.mediaRepository.countByFileKey(
            existing.fileKey
        );
        if (remainingRefs > 0) {
            return;
        }

        try {
            await this.fileStorageService.delete(existing.fileKey);
        } catch (err: unknown) {
            if (!isMissingStorageObjectError(err)) {
                console.warn("Promotional media S3 cleanup failed after DB deletion", {
                    mediaId: id,
                    fileKey: existing.fileKey,
                });
            }
        }
    }
}
