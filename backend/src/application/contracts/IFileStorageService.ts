export interface UploadedPrivateObjectResult {
    storageKey: string;
    versionId?: string;
    eTag?: string;
}

export interface ObjectSecurityMetadata {
    versionId?: string;
    eTag?: string;
    tags: Record<string, string>;
}

export interface SignedAttachmentUrlParams {
    fileKey: string;
    expiresInSeconds: number;
    fileName: string;
    contentType: string;
    versionId?: string;
}

export interface IFileStorageService {
    upload(
        file: Buffer,
        folder: string,
        contentType: string
    ): Promise<string>;

    uploadPrivateAttachment?(
        file: Buffer,
        folder: string,
        contentType: string,
        originalFileName: string
    ): Promise<UploadedPrivateObjectResult>;

    getObjectSecurityState?(
        fileKey: string,
        expectedVersionId?: string
    ): Promise<ObjectSecurityMetadata>;

    getSignedAttachmentUrl?(
        params: SignedAttachmentUrlParams
    ): Promise<string>;

    copyObjectForRescan?(
        fileKey: string
    ): Promise<UploadedPrivateObjectResult>;

    getUrl(
        fileKey: string,
        expiresInSeconds?: number
    ): Promise<string>;

    delete(
        fileKey: string
    ): Promise<void>;
}
