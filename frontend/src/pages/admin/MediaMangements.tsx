import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    AlertCircle,
    CheckCircle2,
    FileCheck,
    HelpCircle,
    Image as ImageIcon,
    Loader2,
    Power,
    RefreshCw,
    UploadCloud,
    Video as VideoIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { getApiErrorMessage } from "@/api/apiError";

import type {
    MediaPage,
    MediaResponseData,
    MediaSlotKey,
    UpdateMediaMetadataPayload,
} from "@/types/media";
import {
    MEDIA_PAGE_LABELS,
    PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH,
    getAcceptAttributeForPlacement,
    getMediaPlacement,
    getPlacementsByPage,
    validatePublicMediaClientFile,
} from "@/constants/mediaPlacements";
import {
    deleteMedia,
    getMedia,
    replaceMedia,
    updateMedia,
    uploadMedia,
} from "@/services/mediaService";

import { MediaPreview } from "@/components/admin/media/MediaPreview";
import { MediaLibrary } from "@/components/admin/media/MediaLibrary";
import {
    MediaEditDialog,
    MediaPreviewDialog,
    MediaReplaceDialog,
} from "@/components/admin/media/MediaActionDialogs";

const PAGE_ORDER: readonly MediaPage[] = ["landing", "login", "register"];

function getErrorStatusCode(error: unknown): number | undefined {
    if (!error || typeof error !== "object") {
        return undefined;
    }
    const maybeAxios = error as { response?: { status?: number } };
    return maybeAxios.response?.status;
}

export default function MediaManagementPage() {
    const { showToast } = useToast();

    const [mediaList, setMediaList] = useState<MediaResponseData[]>([]);
    const [isLoadingMedia, setIsLoadingMedia] = useState(true);
    const [mutatingMediaId, setMutatingMediaId] = useState<string | null>(null);

    const [activeBoardPage, setActiveBoardPage] = useState<MediaPage>("landing");
    const [selectedPage, setSelectedPage] = useState<MediaPage>("landing");
    const [selectedSlotKey, setSelectedSlotKey] = useState<MediaSlotKey | "">("");
    const [altText, setAltText] = useState("");

    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isDragging, setIsDragging] = useState(false);

    const [previewDialogMedia, setPreviewDialogMedia] =
        useState<MediaResponseData | null>(null);
    const [editDialogMedia, setEditDialogMedia] =
        useState<MediaResponseData | null>(null);
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [replaceDialogMedia, setReplaceDialogMedia] =
        useState<MediaResponseData | null>(null);
    const [isReplacing, setIsReplacing] = useState(false);
    const [replaceProgress, setReplaceProgress] = useState(0);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const uploadSectionRef = useRef<HTMLDivElement>(null);
    const previewUrlRef = useRef<string | null>(null);

    const loadMedia = async () => {
        try {
            setIsLoadingMedia(true);
            const response = await getMedia();
            setMediaList(Array.isArray(response.data) ? response.data : []);
        } catch (error) {
            showToast(getApiErrorMessage(error), "error");
        } finally {
            setIsLoadingMedia(false);
        }
    };

    useEffect(() => {
        let cancelled = false;

        const initMedia = async () => {
            try {
                const response = await getMedia();
                if (!cancelled) {
                    setMediaList(Array.isArray(response.data) ? response.data : []);
                }
            } catch (error) {
                if (!cancelled) {
                    showToast(getApiErrorMessage(error), "error");
                }
            } finally {
                if (!cancelled) {
                    setIsLoadingMedia(false);
                }
            }
        };

        void initMedia();

        return () => {
            cancelled = true;
        };
    }, [showToast]);

    useEffect(() => {
        return () => {
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
        };
    }, []);

    const placementsForSelectedPage = useMemo(
        () => getPlacementsByPage(selectedPage),
        [selectedPage]
    );

    const selectedPlacement = useMemo(
        () => getMediaPlacement(selectedSlotKey),
        [selectedSlotKey]
    );

    const activeBySlot = useMemo(() => {
        const map = new Map<MediaSlotKey, MediaResponseData>();
        for (const item of mediaList) {
            if (item.isActive && item.slotKey) {
                map.set(item.slotKey, item);
            }
        }
        return map;
    }, [mediaList]);

    const latestBySlot = useMemo(() => {
        const map = new Map<MediaSlotKey, MediaResponseData>();
        for (const item of mediaList) {
            if (item.slotKey && !map.has(item.slotKey)) {
                map.set(item.slotKey, item);
            }
        }
        return map;
    }, [mediaList]);

    const occupiedPlacement = selectedSlotKey
        ? activeBySlot.get(selectedSlotKey)
        : undefined;

    const setSelectedFileWithPreview = (nextFile: File | null) => {
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }
        if (nextFile) {
            const url = URL.createObjectURL(nextFile);
            previewUrlRef.current = url;
            setPreviewUrl(url);
        } else {
            setPreviewUrl(null);
        }
        setFile(nextFile);
    };

    const validateAndSetFile = (candidateFile: File | null) => {
        setValidationError(null);
        if (!candidateFile) {
            setSelectedFileWithPreview(null);
            return;
        }
        const errorMessage = validatePublicMediaClientFile(
            candidateFile,
            selectedPlacement
        );
        if (errorMessage) {
            setValidationError(errorMessage);
            return;
        }
        setSelectedFileWithPreview(candidateFile);
    };

    const handleClearSelectedFile = () => {
        setSelectedFileWithPreview(null);
        setValidationError(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handlePageChange = (nextPage: MediaPage) => {
        setSelectedPage(nextPage);
        setSelectedSlotKey("");
        setValidationError(null);
    };

    const handleSlotChange = (nextSlot: MediaSlotKey | "") => {
        setSelectedSlotKey(nextSlot);
        setValidationError(null);
        if (file && nextSlot) {
            const nextPlacement = getMediaPlacement(nextSlot);
            const compatibilityErr = validatePublicMediaClientFile(file, nextPlacement);
            if (compatibilityErr) {
                setValidationError(compatibilityErr);
            }
        }
    };

    const handlePreselectPlacement = (page: MediaPage, slotKey: MediaSlotKey) => {
        setSelectedPage(page);
        setSelectedSlotKey(slotKey);
        setValidationError(null);
        uploadSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const handleUploadSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isUploading) return;

        if (!selectedPlacement) {
            setValidationError("Please select a valid placement.");
            return;
        }
        if (!file) {
            setValidationError("Please select a media file to upload.");
            return;
        }
        if (occupiedPlacement) {
            setValidationError(
                "This placement already has an active asset. Use Replace on the existing asset or deactivate it first."
            );
            return;
        }

        const fileErr = validatePublicMediaClientFile(file, selectedPlacement);
        if (fileErr) {
            setValidationError(fileErr);
            return;
        }

        setIsUploading(true);
        setUploadProgress(0);
        setValidationError(null);

        try {
            const response = await uploadMedia({
                file,
                page: selectedPlacement.page,
                section: selectedPlacement.section,
                slotKey: selectedPlacement.slotKey,
                altText: altText.trim(),
                onUploadProgress: setUploadProgress,
            });

            showToast(
                response.message || "Media uploaded successfully.",
                "success"
            );
            handleClearSelectedFile();
            setAltText("");
            setSelectedSlotKey("");
            await loadMedia();
        } catch (error) {
            const message = getApiErrorMessage(error);
            setValidationError(message);
            showToast(message, "error");
            if (getErrorStatusCode(error) === 409) {
                await loadMedia();
            }
        } finally {
            setIsUploading(false);
            setUploadProgress(0);
        }
    };

    const handleSaveMetadata = async (
        id: string,
        payload: UpdateMediaMetadataPayload
    ) => {
        setIsSavingEdit(true);
        try {
            const response = await updateMedia(id, payload);
            showToast(response.message || "Media updated successfully.", "success");
            setEditDialogMedia(null);
            await loadMedia();
        } catch (error) {
            const message = getApiErrorMessage(error);
            showToast(message, "error");
            if (getErrorStatusCode(error) === 409) {
                await loadMedia();
            }
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleReplaceSubmit = async (
        id: string,
        replacementFile: File,
        nextAltText: string,
        slotKey?: MediaSlotKey
    ) => {
        setIsReplacing(true);
        setReplaceProgress(0);
        try {
            const response = await replaceMedia(id, {
                file: replacementFile,
                altText: nextAltText,
                slotKey,
                onUploadProgress: setReplaceProgress,
            });
            showToast(response.message || "Media replaced successfully.", "success");
            setReplaceDialogMedia(null);
            await loadMedia();
        } catch (error) {
            const message = getApiErrorMessage(error);
            showToast(message, "error");
            if (getErrorStatusCode(error) === 409) {
                await loadMedia();
            }
        } finally {
            setIsReplacing(false);
            setReplaceProgress(0);
        }
    };

    const handleToggleActive = async (media: MediaResponseData) => {
        setMutatingMediaId(media.id);
        try {
            const response = await updateMedia(media.id, {
                isActive: !media.isActive,
            });
            showToast(
                response.message ||
                    (media.isActive ? "Media deactivated." : "Media activated."),
                "success"
            );
            await loadMedia();
        } catch (error) {
            showToast(getApiErrorMessage(error), "error");
            if (getErrorStatusCode(error) === 409) {
                await loadMedia();
            }
        } finally {
            setMutatingMediaId(null);
        }
    };

    const handleDeleteMedia = async (id: string) => {
        setMutatingMediaId(id);
        try {
            await deleteMedia(id);
            setMediaList((prev) => prev.filter((item) => item.id !== id));
            showToast("Media deleted successfully", "success");
        } catch (error) {
            showToast(getApiErrorMessage(error), "error");
            await loadMedia();
        } finally {
            setMutatingMediaId(null);
        }
    };

    const boardPlacements = useMemo(
        () => getPlacementsByPage(activeBoardPage),
        [activeBoardPage]
    );

    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-2xl font-semibold text-foreground">
                    Media Management
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Upload, replace, activate, and organize promotional images and videos for Landing, Login, and Registration pages.
                </p>
            </div>

            {/* Placement Overview Organized by Page */}
            <section className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-foreground">
                            Page Placements
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            Each placement supports at most one active asset. Inactive or empty slots gracefully render theme surfaces.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                        {PAGE_ORDER.map((pageKey) => (
                            <Button
                                key={pageKey}
                                type="button"
                                size="sm"
                                variant={activeBoardPage === pageKey ? "default" : "outline"}
                                onClick={() => setActiveBoardPage(pageKey)}
                                className="h-8 text-xs"
                            >
                                {MEDIA_PAGE_LABELS[pageKey]} (
                                {getPlacementsByPage(pageKey).length})
                            </Button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {boardPlacements.map((placement) => {
                        const activeItem = activeBySlot.get(placement.slotKey);
                        const inactiveItem =
                            !activeItem ? latestBySlot.get(placement.slotKey) : undefined;
                        const displayItem = activeItem ?? inactiveItem;
                        const allowsVideo =
                            placement.allowedMediaTypes.includes("video");

                        return (
                            <div
                                key={placement.slotKey}
                                className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-3"
                            >
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <h3 className="text-xs font-semibold text-foreground truncate">
                                                {placement.label}
                                            </h3>
                                            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                                                {placement.description}
                                            </p>
                                        </div>
                                        {activeItem ? (
                                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                                <CheckCircle2 className="h-2.5 w-2.5" />
                                                Active
                                            </span>
                                        ) : inactiveItem ? (
                                            <span className="inline-flex shrink-0 items-center rounded-md bg-secondary border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                                Inactive
                                            </span>
                                        ) : (
                                            <span className="inline-flex shrink-0 items-center rounded-md bg-input border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                Empty
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                                        {allowsVideo ? (
                                            <>
                                                <ImageIcon className="h-3 w-3" />
                                                <VideoIcon className="h-3 w-3 text-primary" />
                                                <span>Image (&lt;=5 MB) or Video (&lt;=50 MB)</span>
                                            </>
                                        ) : (
                                            <>
                                                <ImageIcon className="h-3 w-3" />
                                                <span>Image only: JPG, PNG, WebP (&lt;=5 MB)</span>
                                            </>
                                        )}
                                    </div>

                                    {displayItem?.url ? (
                                        <div className="aspect-video w-full overflow-hidden rounded-lg border border-border bg-black/40">
                                            {displayItem.mediaType === "video" ? (
                                                <video
                                                    src={displayItem.url}
                                                    muted
                                                    playsInline
                                                    preload="metadata"
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <img
                                                    src={displayItem.url}
                                                    alt={
                                                        displayItem.altText ||
                                                        placement.label
                                                    }
                                                    loading="lazy"
                                                    className="h-full w-full object-cover"
                                                />
                                            )}
                                        </div>
                                    ) : (
                                        <div className="aspect-video w-full rounded-lg border border-dashed border-border bg-background/50 flex items-center justify-center text-[11px] text-muted-foreground">
                                            No asset uploaded
                                        </div>
                                    )}
                                </div>

                                {displayItem ? (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setReplaceDialogMedia(displayItem)}
                                            className="h-7 px-2.5 text-[11px]"
                                        >
                                            <RefreshCw className="mr-1 h-3 w-3" />
                                            Replace
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setEditDialogMedia(displayItem)}
                                            className="h-7 px-2.5 text-[11px]"
                                        >
                                            Edit Alt
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={mutatingMediaId === displayItem.id}
                                            onClick={() => handleToggleActive(displayItem)}
                                            className="h-7 px-2.5 text-[11px]"
                                        >
                                            <Power className="mr-1 h-3 w-3" />
                                            {displayItem.isActive ? "Deactivate" : "Activate"}
                                        </Button>
                                    </div>
                                ) : (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                            handlePreselectPlacement(
                                                placement.page,
                                                placement.slotKey
                                            )
                                        }
                                        className="h-8 w-full text-xs"
                                    >
                                        <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
                                        Select for Upload
                                    </Button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Upload Form + Preview */}
            <div
                ref={uploadSectionRef}
                className="grid grid-cols-1 gap-6 items-start lg:grid-cols-12 pt-4 border-t border-border"
            >
                <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
                    <form onSubmit={handleUploadSubmit} className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="media-page"
                                    className="text-xs font-medium text-foreground"
                                >
                                    Page <span className="text-primary">*</span>
                                </Label>
                                <select
                                    id="media-page"
                                    value={selectedPage}
                                    disabled={isUploading}
                                    onChange={(e) =>
                                        handlePageChange(e.target.value as MediaPage)
                                    }
                                    className="h-10 w-full cursor-pointer rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring disabled:opacity-50"
                                >
                                    {PAGE_ORDER.map((pageKey) => (
                                        <option key={pageKey} value={pageKey}>
                                            {MEDIA_PAGE_LABELS[pageKey]}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <Label
                                    htmlFor="media-placement"
                                    className="text-xs font-medium text-foreground"
                                >
                                    Placement <span className="text-primary">*</span>
                                </Label>
                                <select
                                    id="media-placement"
                                    value={selectedSlotKey}
                                    disabled={isUploading}
                                    onChange={(e) =>
                                        handleSlotChange(
                                            e.target.value as MediaSlotKey | ""
                                        )
                                    }
                                    className="h-10 w-full cursor-pointer rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring disabled:opacity-50"
                                >
                                    <option value="" disabled>
                                        Select placement...
                                    </option>
                                    {placementsForSelectedPage.map((placement) => {
                                        const isOccupied = activeBySlot.has(
                                            placement.slotKey
                                        );
                                        return (
                                            <option
                                                key={placement.slotKey}
                                                value={placement.slotKey}
                                            >
                                                {placement.label}
                                                {isOccupied ? " [Active - Use Replace]" : ""}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                        </div>

                        {selectedPlacement && (
                            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>{selectedPlacement.description}</span>
                            </p>
                        )}

                        {occupiedPlacement && (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
                                <span>
                                    This placement currently has an active asset (
                                    {occupiedPlacement.originalName}). Replace it directly
                                    to avoid gaps or deactivate it first.
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        setReplaceDialogMedia(occupiedPlacement)
                                    }
                                    className="h-7 shrink-0 text-[11px]"
                                >
                                    Replace Existing
                                </Button>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label
                                htmlFor="media-alt-text"
                                className="text-xs font-medium text-foreground"
                            >
                                Alternative Text
                            </Label>
                            <Input
                                id="media-alt-text"
                                value={altText}
                                disabled={isUploading}
                                maxLength={PUBLIC_MEDIA_MAX_ALT_TEXT_LENGTH}
                                onChange={(e) => setAltText(e.target.value)}
                                placeholder={
                                    selectedPlacement?.decorativeByDefault
                                        ? "Optional for decorative backgrounds"
                                        : "Describe image content for accessibility"
                                }
                                className="bg-input border-border text-xs"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">
                                Asset File <span className="text-primary">*</span>
                            </Label>

                            <div
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    if (!isUploading) setIsDragging(true);
                                }}
                                onDragLeave={(e) => {
                                    e.preventDefault();
                                    setIsDragging(false);
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setIsDragging(false);
                                    if (!isUploading) {
                                        validateAndSetFile(
                                            e.dataTransfer.files?.[0] ?? null
                                        );
                                    }
                                }}
                                onClick={() =>
                                    !isUploading && fileInputRef.current?.click()
                                }
                                className={`relative flex min-h-[165px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                                    isDragging
                                        ? "border-primary bg-primary/10"
                                        : "border-border bg-input/50 hover:border-primary/60 hover:bg-input"
                                } ${isUploading ? "pointer-events-none opacity-50" : ""}`}
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={getAcceptAttributeForPlacement(
                                        selectedPlacement
                                    )}
                                    onChange={(e) =>
                                        validateAndSetFile(e.target.files?.[0] ?? null)
                                    }
                                    disabled={isUploading}
                                    className="hidden"
                                />

                                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary text-primary shadow-xs">
                                    <UploadCloud className="h-5 w-5" />
                                </div>

                                <p className="text-xs font-semibold text-foreground">
                                    Click to select or drag and drop media file
                                </p>
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    {selectedPlacement &&
                                    !selectedPlacement.allowedMediaTypes.includes("video")
                                        ? "Images only: JPG, PNG, WebP (up to 5 MB)"
                                        : "Images: JPG, PNG, WebP (up to 5 MB) • Videos: MP4, WebM (up to 50 MB)"}
                                </p>

                                {file && (
                                    <div className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-medium text-primary">
                                        <FileCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                                        <span className="truncate">
                                            Selected: {file.name}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {isUploading && (
                            <div className="space-y-1">
                                <div className="flex justify-between text-[11px] text-muted-foreground">
                                    <span>Uploading asset...</span>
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

                        {validationError && (
                            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                                <AlertCircle className="h-4 w-4 shrink-0" />
                                <span>{validationError}</span>
                            </div>
                        )}

                        <div className="flex flex-col items-center justify-end gap-2.5 border-t border-border pt-2 sm:flex-row">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={
                                    isUploading ||
                                    (!file && !selectedSlotKey && !altText)
                                }
                                onClick={() => {
                                    handleClearSelectedFile();
                                    setSelectedSlotKey("");
                                    setAltText("");
                                }}
                                className="h-9 w-full border-border bg-card px-4 text-xs text-foreground hover:bg-muted sm:w-auto"
                            >
                                Reset
                            </Button>

                            <Button
                                type="submit"
                                disabled={
                                    isUploading ||
                                    !file ||
                                    !selectedSlotKey ||
                                    Boolean(occupiedPlacement)
                                }
                                className="flex h-9 w-full items-center justify-center gap-2 bg-primary px-5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                            >
                                {isUploading ? (
                                    <>
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        <span>Uploading...</span>
                                    </>
                                ) : (
                                    <>
                                        <UploadCloud className="h-3.5 w-3.5" />
                                        <span>Upload Media</span>
                                    </>
                                )}
                            </Button>
                        </div>
                    </form>
                </div>

                <div className="lg:col-span-5">
                    <MediaPreview
                        file={file}
                        previewUrl={previewUrl}
                        onClear={handleClearSelectedFile}
                        disabled={isUploading}
                    />
                </div>
            </div>

            <MediaLibrary
                mediaList={mediaList}
                isLoading={isLoadingMedia}
                mutatingMediaId={mutatingMediaId}
                onPreview={setPreviewDialogMedia}
                onEdit={setEditDialogMedia}
                onReplace={setReplaceDialogMedia}
                onToggleActive={handleToggleActive}
                onDelete={handleDeleteMedia}
            />

            <MediaPreviewDialog
                media={previewDialogMedia}
                onClose={() => setPreviewDialogMedia(null)}
            />
            <MediaEditDialog
                media={editDialogMedia}
                isSaving={isSavingEdit}
                onClose={() => setEditDialogMedia(null)}
                onSave={handleSaveMetadata}
            />
            <MediaReplaceDialog
                media={replaceDialogMedia}
                isReplacing={isReplacing}
                uploadProgress={replaceProgress}
                onClose={() => setReplaceDialogMedia(null)}
                onReplace={handleReplaceSubmit}
            />
        </div>
    );
}
