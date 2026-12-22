import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, UploadCloud } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    MEDIA_PLACEMENTS,
    PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH,
    formatMediaFormatBadge,
    getAcceptAttributeForPlacement,
    getMediaPlacement,
    validatePublicMediaClientFile,
} from "@/constants/mediaPlacements";
import type {
    MediaResponseData,
    MediaSlotKey,
    UpdateMediaMetadataPayload,
} from "@/types/media";

interface PreviewDialogProps {
    media: MediaResponseData | null;
    onClose: () => void;
}

export const MediaPreviewDialog: React.FC<PreviewDialogProps> = ({
    media,
    onClose,
}) => {
    const placement = getMediaPlacement(media?.slotKey);

    return (
        <Dialog open={Boolean(media)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-2xl bg-card border-border text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold">
                        {placement ? placement.label : media?.originalName ?? "Media Preview"}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        {media
                            ? `${formatMediaFormatBadge(media.mimeType, media.mediaType)} • ${(media.size / (1024 * 1024)).toFixed(2)} MB • ${media.isActive ? "Active" : media.legacyUnassigned ? "Legacy Unassigned" : "Inactive"}`
                            : ""}
                    </DialogDescription>
                </DialogHeader>

                {media && (
                    <div className="space-y-3">
                        <div className="overflow-hidden rounded-xl border border-border bg-black/50 aspect-video flex items-center justify-center">
                            {media.url ? (
                                media.mediaType === "video" ? (
                                    <video
                                        key={media.url}
                                        src={media.url}
                                        controls
                                        playsInline
                                        className="h-full w-full object-contain"
                                    />
                                ) : (
                                    <img
                                        src={media.url}
                                        alt={media.altText || media.originalName}
                                        className="h-full w-full object-contain"
                                    />
                                )
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Preview URL unavailable.
                                </p>
                            )}
                        </div>

                        <div className="rounded-lg border border-border bg-input/40 p-3 text-xs space-y-1">
                            <p className="text-muted-foreground">
                                <span className="font-medium text-foreground">File:</span>{" "}
                                {media.originalName}
                            </p>
                            <p className="text-muted-foreground">
                                <span className="font-medium text-foreground">Alt Text:</span>{" "}
                                {media.altText || "None (decorative)"}
                            </p>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

interface EditMediaDialogProps {
    media: MediaResponseData | null;
    isSaving: boolean;
    onClose: () => void;
    onSave: (id: string, payload: UpdateMediaMetadataPayload) => Promise<void>;
}

export const MediaEditDialog: React.FC<EditMediaDialogProps> = ({
    media,
    isSaving,
    onClose,
    onSave,
}) => {
    return (
        <Dialog open={Boolean(media)} onOpenChange={(open) => !open && !isSaving && onClose()}>
            {media && (
                <MediaEditDialogContent
                    key={media.id}
                    media={media}
                    isSaving={isSaving}
                    onClose={onClose}
                    onSave={onSave}
                />
            )}
        </Dialog>
    );
};

interface MediaEditDialogContentProps {
    media: MediaResponseData;
    isSaving: boolean;
    onClose: () => void;
    onSave: (id: string, payload: UpdateMediaMetadataPayload) => Promise<void>;
}

const MediaEditDialogContent: React.FC<MediaEditDialogContentProps> = ({
    media,
    isSaving,
    onClose,
    onSave,
}) => {
    const [slotKey, setSlotKey] = useState<MediaSlotKey | "">(
        media.slotKey ?? ""
    );
    const [altText, setAltText] = useState(media.altText ?? "");
    const [error, setError] = useState<string | null>(null);

    const compatiblePlacements = MEDIA_PLACEMENTS.filter((placement) =>
        placement.allowedMediaTypes.includes(media.mediaType)
    );

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!slotKey) {
            setError("Please select a valid placement for this media item.");
            return;
        }

        if (altText.trim().length > PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH) {
            setError(`Alt text cannot exceed ${PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH} characters.`);
            return;
        }

        setError(null);
        await onSave(media.id, {
            slotKey,
            altText: altText.trim(),
        });
    };

    return (
        <DialogContent className="sm:max-w-lg bg-card border-border text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold">
                        {media.legacyUnassigned
                            ? "Assign Placement & Edit Metadata"
                            : "Edit Media Metadata"}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Update the placement or accessible alternative text for{" "}
                        {media.originalName}.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="edit-slot-select" className="text-xs">
                            Placement
                        </Label>
                        <select
                            id="edit-slot-select"
                            value={slotKey}
                            disabled={isSaving}
                            onChange={(e) => setSlotKey(e.target.value as MediaSlotKey)}
                            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                        >
                            <option value="" disabled>
                                Select placement...
                            </option>
                            {compatiblePlacements.map((placement) => (
                                <option key={placement.slotKey} value={placement.slotKey}>
                                    {placement.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="edit-alt-text" className="text-xs">
                            Alternative Text
                        </Label>
                        <Input
                            id="edit-alt-text"
                            value={altText}
                            disabled={isSaving}
                            maxLength={PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH}
                            onChange={(e) => setAltText(e.target.value)}
                            placeholder="Describe informative visual content (leave empty if decorative)"
                            className="bg-input border-border text-xs"
                        />
                    </div>

                    {error && (
                        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={isSaving}
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isSaving || !slotKey}>
                            {isSaving ? (
                                <>
                                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                "Save Changes"
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
    );
};

interface ReplaceMediaDialogProps {
    media: MediaResponseData | null;
    isReplacing: boolean;
    uploadProgress: number;
    onClose: () => void;
    onReplace: (
        id: string,
        file: File,
        altText: string,
        slotKey?: MediaSlotKey
    ) => Promise<void>;
}

export const MediaReplaceDialog: React.FC<ReplaceMediaDialogProps> = ({
    media,
    isReplacing,
    uploadProgress,
    onClose,
    onReplace,
}) => {
    return (
        <Dialog
            open={Boolean(media)}
            onOpenChange={(open) => !open && !isReplacing && onClose()}
        >
            {media && (
                <MediaReplaceDialogContent
                    key={media.id}
                    media={media}
                    isReplacing={isReplacing}
                    uploadProgress={uploadProgress}
                    onClose={onClose}
                    onReplace={onReplace}
                />
            )}
        </Dialog>
    );
};

interface MediaReplaceDialogContentProps {
    media: MediaResponseData;
    isReplacing: boolean;
    uploadProgress: number;
    onClose: () => void;
    onReplace: (
        id: string,
        file: File,
        altText: string,
        slotKey?: MediaSlotKey
    ) => Promise<void>;
}

const MediaReplaceDialogContent: React.FC<MediaReplaceDialogContentProps> = ({
    media,
    isReplacing,
    uploadProgress,
    onClose,
    onReplace,
}) => {
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [altText, setAltText] = useState(media.altText ?? "");
    const [slotKey, setSlotKey] = useState<MediaSlotKey | "">(
        media.slotKey ?? ""
    );
    const [error, setError] = useState<string | null>(null);
    const previewUrlRef = useRef<string | null>(null);

    useEffect(() => {
        return () => {
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
        };
    }, []);

    const updateSelectedFile = (nextFile: File | null) => {
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }
        if (nextFile) {
            const nextUrl = URL.createObjectURL(nextFile);
            previewUrlRef.current = nextUrl;
            setPreviewUrl(nextUrl);
        } else {
            setPreviewUrl(null);
        }
        setSelectedFile(nextFile);
    };

    const placement = getMediaPlacement(slotKey || media.slotKey);

    const handleFileSelect = (file: File | null) => {
        setError(null);
        if (!file) {
            updateSelectedFile(null);
            return;
        }
        const validationMessage = validatePublicMediaClientFile(file, placement);
        if (validationMessage) {
            setError(validationMessage);
            updateSelectedFile(null);
            return;
        }
        updateSelectedFile(file);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!slotKey) {
            setError("Assign a valid placement before replacing this media file.");
            return;
        }
        if (!selectedFile) {
            setError("Choose a replacement file first.");
            return;
        }
        const validationMessage = validatePublicMediaClientFile(selectedFile, placement);
        if (validationMessage) {
            setError(validationMessage);
            return;
        }

        setError(null);
        await onReplace(
            media.id,
            selectedFile,
            altText.trim(),
            media.legacyUnassigned ? slotKey : undefined
        );
    };

    return (
        <DialogContent className="sm:max-w-lg bg-card border-border text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold">
                        Replace Media File
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        {placement
                            ? `${placement.label} — ${placement.allowedMediaTypes.includes("video") ? "JPG, PNG, WebP (max 5 MB) or MP4, WebM (max 50 MB)" : "Images only: JPG, PNG, WebP (max 5 MB)"}`
                            : "Select a target placement and replacement asset."}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {!media.slotKey && (
                        <div className="space-y-1.5">
                            <Label htmlFor="replace-slot-select" className="text-xs">
                                Target Placement
                            </Label>
                            <select
                                id="replace-slot-select"
                                value={slotKey}
                                disabled={isReplacing}
                                onChange={(e) => {
                                    setSlotKey(e.target.value as MediaSlotKey);
                                    updateSelectedFile(null);
                                    setError(null);
                                }}
                                className="h-10 w-full rounded-lg border border-border bg-input px-3 text-xs text-foreground"
                            >
                                <option value="" disabled>
                                    Select placement...
                                </option>
                                {MEDIA_PLACEMENTS.map((p) => (
                                    <option key={p.slotKey} value={p.slotKey}>
                                        {p.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <Label htmlFor="replace-file-input" className="text-xs">
                            Replacement File
                        </Label>
                        <Input
                            id="replace-file-input"
                            type="file"
                            disabled={isReplacing || !slotKey}
                            accept={getAcceptAttributeForPlacement(placement)}
                            onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
                            className="bg-input border-border text-xs cursor-pointer"
                        />
                    </div>

                    {previewUrl && selectedFile && (
                        <div className="overflow-hidden rounded-lg border border-border bg-black/30 aspect-video flex items-center justify-center">
                            {selectedFile.type.startsWith("video/") ? (
                                <video
                                    src={previewUrl}
                                    controls
                                    playsInline
                                    className="h-full w-full object-contain"
                                />
                            ) : (
                                <img
                                    src={previewUrl}
                                    alt={selectedFile.name}
                                    className="h-full w-full object-contain"
                                />
                            )}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <Label htmlFor="replace-alt-text" className="text-xs">
                            Alternative Text
                        </Label>
                        <Input
                            id="replace-alt-text"
                            value={altText}
                            disabled={isReplacing}
                            maxLength={PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH}
                            onChange={(e) => setAltText(e.target.value)}
                            placeholder="Describe visual content (optional for decorative backdrops)"
                            className="bg-input border-border text-xs"
                        />
                    </div>

                    {isReplacing && (
                        <div className="space-y-1">
                            <div className="flex justify-between text-[11px] text-muted-foreground">
                                <span>Uploading replacement...</span>
                                <span>{uploadProgress}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                                <div
                                    className="h-full bg-primary transition-all duration-150"
                                    style={{ width: `${uploadProgress}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={isReplacing}
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={isReplacing || !selectedFile || !slotKey}
                        >
                            {isReplacing ? (
                                <>
                                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                                    Replacing...
                                </>
                            ) : (
                                <>
                                    <UploadCloud className="mr-2 h-3.5 w-3.5" />
                                    Confirm Replace
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
    );
};

