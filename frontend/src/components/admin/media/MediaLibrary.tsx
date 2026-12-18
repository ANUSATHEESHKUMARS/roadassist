import React, { useMemo, useState } from "react";
import {
    Calendar,
    CheckCircle2,
    Edit3,
    Eye,
    HardDrive,
    Image as ImageIcon,
    Loader2,
    Power,
    RefreshCw,
    Trash2,
    Video as VideoIcon,
} from "lucide-react";
import type { MediaResponseData } from "@/types/media";
import {
    formatMediaFormatBadge,
    getMediaPlacement,
} from "@/constants/mediaPlacements";
import { Button } from "@/components/ui/button";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type LibraryFilter = "all" | "active" | "inactive" | "legacy";

interface MediaLibraryProps {
    mediaList: MediaResponseData[];
    isLoading?: boolean;
    mutatingMediaId?: string | null;
    onPreview: (media: MediaResponseData) => void;
    onEdit: (media: MediaResponseData) => void;
    onReplace: (media: MediaResponseData) => void;
    onToggleActive: (media: MediaResponseData) => void;
    onDelete: (id: string) => void;
}

const formatBytesToMB = (bytes: number): string => {
    if (bytes === 0) return "0 MB";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
};

const formatDate = (dateString: string): string => {
    try {
        const date = new Date(dateString);
        return date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
        });
    } catch {
        return dateString;
    }
};

export const MediaLibrary: React.FC<MediaLibraryProps> = ({
    mediaList,
    isLoading = false,
    mutatingMediaId = null,
    onPreview,
    onEdit,
    onReplace,
    onToggleActive,
    onDelete,
}) => {
    const [filter, setFilter] = useState<LibraryFilter>("all");

    const counts = useMemo(() => {
        let active = 0;
        let inactive = 0;
        let legacy = 0;
        for (const item of mediaList) {
            if (item.legacyUnassigned) {
                legacy += 1;
            } else if (item.isActive) {
                active += 1;
            } else {
                inactive += 1;
            }
        }
        return { all: mediaList.length, active, inactive, legacy };
    }, [mediaList]);

    const filteredMedia = useMemo(() => {
        if (filter === "active") {
            return mediaList.filter((item) => !item.legacyUnassigned && item.isActive);
        }
        if (filter === "inactive") {
            return mediaList.filter((item) => !item.legacyUnassigned && !item.isActive);
        }
        if (filter === "legacy") {
            return mediaList.filter((item) => item.legacyUnassigned);
        }
        return mediaList;
    }, [filter, mediaList]);

    return (
        <section className="space-y-4 pt-6 border-t border-border">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-base font-bold tracking-tight text-foreground">
                        Media Library & Legacy Records
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Inspect uploaded assets, assign legacy items, replace files, or control active status.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {(
                        [
                            { id: "all", label: `All (${counts.all})` },
                            { id: "active", label: `Active (${counts.active})` },
                            { id: "inactive", label: `Inactive (${counts.inactive})` },
                            { id: "legacy", label: `Legacy (${counts.legacy})` },
                        ] as const
                    ).map((tab) => (
                        <Button
                            key={tab.id}
                            type="button"
                            size="sm"
                            variant={filter === tab.id ? "default" : "outline"}
                            onClick={() => setFilter(tab.id)}
                            className="h-8 text-xs"
                        >
                            {tab.label}
                        </Button>
                    ))}
                </div>
            </div>

            {isLoading ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-border bg-card p-8 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mb-2" />
                    <p className="text-xs font-medium text-foreground">Loading media assets...</p>
                </div>
            ) : filteredMedia.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 p-8 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary border border-border text-muted-foreground mb-3">
                        <ImageIcon className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">
                        No media in this view
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                        Upload a new asset above or switch filters to review other items.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredMedia.map((media) => {
                        const isVideo = media.mediaType === "video";
                        const placement = getMediaPlacement(media.slotKey);
                        const isBusy = mutatingMediaId === media.id;
                        const formatBadge = formatMediaFormatBadge(
                            media.mimeType,
                            media.mediaType
                        );

                        return (
                            <div
                                key={media.id}
                                className="group flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-card shadow-xs hover:border-border/80 transition-colors"
                            >
                                <div className="relative aspect-video w-full bg-background/60 overflow-hidden border-b border-border flex items-center justify-center">
                                    {media.url ? (
                                        isVideo ? (
                                            <video
                                                key={media.url}
                                                src={media.url}
                                                controls
                                                playsInline
                                                preload="metadata"
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <img
                                                src={media.url}
                                                alt={media.altText || media.originalName}
                                                loading="lazy"
                                                className="h-full w-full object-cover group-hover:scale-102 transition-transform duration-300"
                                            />
                                        )
                                    ) : (
                                        <span className="text-xs text-muted-foreground">
                                            Preview unavailable
                                        </span>
                                    )}

                                    <div className="absolute top-2.5 left-2.5 pointer-events-none flex flex-wrap gap-1.5">
                                        {media.legacyUnassigned ? (
                                            <span className="inline-flex items-center rounded-md bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
                                                Legacy Unassigned
                                            </span>
                                        ) : media.isActive ? (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 uppercase">
                                                <CheckCircle2 className="h-2.5 w-2.5" />
                                                Active
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center rounded-md bg-secondary/90 border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                                                Inactive
                                            </span>
                                        )}
                                    </div>

                                    <div className="absolute top-2.5 right-2.5 pointer-events-none">
                                        <span className="inline-flex items-center gap-1 rounded-md bg-background/85 backdrop-blur-xs border border-border/80 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                                            {isVideo ? (
                                                <VideoIcon className="h-3 w-3 text-primary" />
                                            ) : (
                                                <ImageIcon className="h-3 w-3 text-foreground" />
                                            )}
                                            <span>{formatBadge}</span>
                                        </span>
                                    </div>
                                </div>

                                <div className="p-3.5 space-y-3">
                                    <div>
                                        <p className="text-[11px] font-medium text-primary truncate">
                                            {placement
                                                ? placement.label
                                                : `Legacy section: ${media.section}`}
                                        </p>
                                        <p
                                            className="text-xs font-semibold text-foreground truncate mt-0.5"
                                            title={media.originalName}
                                        >
                                            {media.originalName}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                                            Alt: {media.altText || "None (decorative)"}
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                                        <div className="flex items-center gap-1.5">
                                            <HardDrive className="h-3 w-3 shrink-0" />
                                            <span>{formatBytesToMB(media.size)}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 font-mono text-[10px]">
                                            <Calendar className="h-3 w-3 shrink-0" />
                                            <span>{formatDate(media.createdAt)}</span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isBusy}
                                            onClick={() => onPreview(media)}
                                            className="h-8 text-xs"
                                        >
                                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                                            Preview
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isBusy}
                                            onClick={() => onEdit(media)}
                                            className="h-8 text-xs"
                                        >
                                            <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                                            {media.legacyUnassigned ? "Assign" : "Edit"}
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isBusy}
                                            onClick={() => onReplace(media)}
                                            className="h-8 text-xs"
                                        >
                                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                            Replace
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isBusy || media.legacyUnassigned}
                                            onClick={() => onToggleActive(media)}
                                            className="h-8 text-xs"
                                        >
                                            <Power className="mr-1.5 h-3.5 w-3.5" />
                                            {media.isActive ? "Deactivate" : "Activate"}
                                        </Button>
                                    </div>

                                    <AlertDialog>
                                        <AlertDialogTrigger className="flex w-full items-center justify-center gap-2 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 cursor-pointer disabled:opacity-50">
                                            <Trash2 className="h-3.5 w-3.5" />
                                            Delete
                                        </AlertDialogTrigger>

                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Delete media?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    Are you sure you want to delete{" "}
                                                    <span className="font-medium text-foreground">
                                                        {media.originalName}
                                                    </span>
                                                    ? If it is currently active, the placement will fall back to its empty surface.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>

                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                <AlertDialogAction
                                                    onClick={() => onDelete(media.id)}
                                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                >
                                                    Delete
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
};
