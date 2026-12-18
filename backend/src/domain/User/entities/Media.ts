import type {
    MediaPage,
    MediaSlotKey,
} from "../../../application/constants/mediaPlacements.js";

export type MediaType = "image" | "video";

export interface MediaProps {
    id?: string | undefined;

    originalName: string;
    fileKey: string;
    mimeType: string;
    mediaType: MediaType;
    size: number;
    section: string;

    page?: MediaPage | undefined;
    slotKey?: MediaSlotKey | undefined;
    altText?: string | undefined;
    isActive?: boolean | undefined;
    uploadedBy?: string | undefined;
    version?: number | undefined;

    createdAt?: Date | undefined;
    updatedAt?: Date | undefined;
}

export class Media {

    private readonly _id : string | undefined;

    private readonly _originalName: string;
    private readonly _fileKey: string;
    private readonly _mimeType: string;
    private readonly _mediaType: MediaType;
    private readonly _size: number;
    private readonly _section: string;

    private readonly _page: MediaPage | undefined;
    private readonly _slotKey: MediaSlotKey | undefined;
    private readonly _altText: string;
    private readonly _isActive: boolean;
    private readonly _uploadedBy: string | undefined;
    private readonly _version: number;

    private readonly _createdAt: Date;
    private _updatedAt: Date;

    constructor(props: MediaProps) {

        this._id = props.id;

        this._originalName = props.originalName;
        this._fileKey = props.fileKey;
        this._mimeType = props.mimeType;
        this._mediaType = props.mediaType;
        this._size = props.size;
        this._section = props.section;

        this._page = props.page;
        this._slotKey = props.slotKey;
        this._altText = props.altText ?? "";
        this._isActive = props.isActive ?? false;
        this._uploadedBy = props.uploadedBy;
        this._version = props.version ?? 0;

        this._createdAt = props.createdAt ?? new Date();
        this._updatedAt = props.updatedAt ?? new Date();
    }



    get id(): string | undefined {
        return this._id;
    }

    get originalName(): string {
        return this._originalName;
    }

    get fileKey(): string {
        return this._fileKey;
    }

    get mimeType(): string {
        return this._mimeType;
    }

    get mediaType(): MediaType {
        return this._mediaType;
    }

    get size(): number {
        return this._size;
    }

    get section(): string {
        return this._section;
    }

    get page(): MediaPage | undefined {
        return this._page;
    }

    get slotKey(): MediaSlotKey | undefined {
        return this._slotKey;
    }

    get altText(): string {
        return this._altText;
    }

    get isActive(): boolean {
        return this._isActive;
    }

    get uploadedBy(): string | undefined {
        return this._uploadedBy;
    }

    get version(): number {
        return this._version;
    }

    get createdAt(): Date {
        return this._createdAt;
    }

    get updatedAt(): Date {
        return this._updatedAt;
    }

    get isLegacyUnassigned(): boolean {
        return !this._slotKey || !this._page;
    }

    public touch(): void {
        this._updatedAt = new Date();
    }
}