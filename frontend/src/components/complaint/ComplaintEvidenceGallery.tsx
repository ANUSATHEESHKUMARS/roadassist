import { ExternalLink, FileText, Image as ImageIcon } from "lucide-react";
import type { ComplaintEvidenceView } from "@/types/complaint";

interface ComplaintEvidenceGalleryProps {
    attachments: ComplaintEvidenceView[];
    emptyText?: string;
}

export function ComplaintEvidenceGallery({
    attachments,
    emptyText = "No evidence uploaded.",
}: ComplaintEvidenceGalleryProps) {
    if (!attachments || attachments.length === 0) {
        return (
            <p className="text-xs text-muted-foreground">{emptyText}</p>
        );
    }

    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {attachments.map((item) => {
                const isImage = item.mimeType.startsWith("image/");
                const sizeKb = Math.max(1, Math.round(item.sizeBytes / 1024));

                return (
                    <div
                        key={item.storageKey}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs"
                    >
                        {isImage && item.signedUrl ? (
                            <a
                                href={item.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="group block overflow-hidden rounded-md border border-border bg-background"
                            >
                                <img
                                    src={item.signedUrl}
                                    alt={item.originalName}
                                    className="h-32 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                />
                            </a>
                        ) : (
                            <div className="flex items-center gap-2 rounded-md border border-border bg-background/60 p-3">
                                {isImage ? (
                                    <ImageIcon className="size-4 shrink-0 text-primary" />
                                ) : (
                                    <FileText className="size-4 shrink-0 text-primary" />
                                )}
                                <span className="truncate font-medium text-foreground">
                                    {item.originalName}
                                </span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <p className="truncate font-medium text-foreground">
                                    {item.originalName}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    {item.mimeType} · {sizeKb} KB
                                </p>
                            </div>

                            {item.signedUrl && (
                                <a
                                    href={item.signedUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-primary hover:bg-muted"
                                >
                                    <span>View</span>
                                    <ExternalLink className="size-3" />
                                </a>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

