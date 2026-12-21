import { useState, type ChangeEvent, type FormEvent } from "react";
import { AlertTriangle, FileUp, Loader2, ShieldAlert, Trash2, X } from "lucide-react";

import { getApiErrorMessage } from "@/api/apiError";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { complaintService } from "@/services/complaint/complaintService";
import {
    COMPLAINT_CATEGORY_OPTIONS,
    type ComplaintCategory,
    type ComplaintServiceType,
    type CustomerComplaintDetail,
} from "@/types/complaint";

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
]);

interface ReportProblemModalProps {
    open: boolean;
    onClose: () => void;
    serviceId: string;
    serviceType: ComplaintServiceType;
    serviceReferenceLabel: string;
    mechanicName: string;
    onSubmitted?: (complaint: CustomerComplaintDetail) => void;
}

export function ReportProblemModal({
    open,
    onClose,
    serviceId,
    serviceType,
    serviceReferenceLabel,
    mechanicName,
    onSubmitted,
}: ReportProblemModalProps) {
    const { showToast } = useToast();
    const [category, setCategory] = useState<ComplaintCategory>("overcharging");
    const [description, setDescription] = useState("");
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [uploadProgress, setUploadProgress] = useState<number>(0);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    if (!open) return null;

    const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
        const incoming = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (incoming.length === 0) return;

        const nextFiles = [...selectedFiles];
        for (const file of incoming) {
            if (nextFiles.length >= MAX_FILES) {
                setErrorMessage(`You can attach up to ${MAX_FILES} evidence files.`);
                break;
            }
            if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
                setErrorMessage(
                    `"${file.name}" is not supported. Upload JPEG, PNG, WebP, or PDF files only.`
                );
                continue;
            }
            if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
                setErrorMessage(
                    `"${file.name}" exceeds the 5 MB file size limit.`
                );
                continue;
            }
            nextFiles.push(file);
        }
        setSelectedFiles(nextFiles);
    };

    const handleRemoveFile = (index: number) => {
        setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        const trimmed = description.trim();
        if (trimmed.length < 10) {
            setErrorMessage(
                "Please describe the issue in at least 10 characters."
            );
            return;
        }
        if (trimmed.length > 2000) {
            setErrorMessage("Description cannot exceed 2000 characters.");
            return;
        }

        setErrorMessage(null);
        setIsSubmitting(true);
        setUploadProgress(0);

        try {
            let evidenceAttachments = undefined;
            if (selectedFiles.length > 0) {
                const uploaded = await complaintService.uploadCustomerEvidence(
                    selectedFiles,
                    (percent) => setUploadProgress(percent)
                );
                evidenceAttachments = uploaded.map((item) => ({
                    storageKey: item.storageKey,
                    originalName: item.originalName,
                    mimeType: item.mimeType,
                    sizeBytes: item.sizeBytes,
                }));
            }

            const created = await complaintService.createComplaint({
                serviceId,
                serviceType,
                category,
                description: trimmed,
                ...(evidenceAttachments ? { evidenceAttachments } : {}),
            });

            showToast(
                `Complaint ${created.complaintRef} submitted for admin review.`,
                "success"
            );
            setDescription("");
            setSelectedFiles([]);
            setUploadProgress(0);
            onSubmitted?.(created);
            onClose();
        } catch (error) {
            const msg = getApiErrorMessage(error);
            setErrorMessage(msg);
            showToast(msg, "error");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-problem-title"
        >
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card shadow-2xl">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div className="flex items-center gap-2.5">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                            <ShieldAlert className="size-4" />
                        </div>
                        <div>
                            <h2
                                id="report-problem-title"
                                className="text-sm font-semibold text-foreground"
                            >
                                Report a Problem
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Formal service complaint reviewed by RoadAssist Admin
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        aria-label="Close report modal"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
                        <div>
                            <p className="text-[11px] text-muted-foreground">
                                Service Reference
                            </p>
                            <p className="font-mono font-semibold text-foreground">
                                {serviceReferenceLabel}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-muted-foreground">
                                Service Type &amp; Mechanic
                            </p>
                            <p className="font-semibold capitalize text-foreground">
                                {serviceType} · {mechanicName}
                            </p>
                        </div>
                    </div>

                    {errorMessage && (
                        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                            <span>{errorMessage}</span>
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label
                            htmlFor="complaint-category"
                            className="block text-xs font-medium text-foreground"
                        >
                            Complaint Category
                        </label>
                        <select
                            id="complaint-category"
                            value={category}
                            onChange={(e) =>
                                setCategory(e.target.value as ComplaintCategory)
                            }
                            disabled={isSubmitting}
                            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        >
                            {COMPLAINT_CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <label
                            htmlFor="complaint-description"
                            className="block text-xs font-medium text-foreground"
                        >
                            Describe What Happened
                        </label>
                        <textarea
                            id="complaint-description"
                            rows={4}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            disabled={isSubmitting}
                            placeholder="Explain the fraud, overcharging, incomplete repair, vehicle damage, or misconduct clearly..."
                            className="w-full rounded-lg border border-border bg-input p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                            maxLength={2000}
                        />
                        <p className="text-[11px] text-muted-foreground">
                            Minimum 10 characters ({description.trim().length}/2000)
                        </p>
                    </div>

                    <div className="space-y-2">
                        <label className="block text-xs font-medium text-foreground">
                            Supporting Evidence (Optional, up to {MAX_FILES} files · JPEG, PNG, WebP, or PDF · Max 5 MB each)
                        </label>
                        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-3 text-xs font-medium text-foreground hover:border-primary/50 hover:bg-muted/40">
                            <FileUp className="size-4 text-primary" />
                            <span>Choose Evidence Files</span>
                            <input
                                type="file"
                                multiple
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                onChange={handleFileSelect}
                                disabled={isSubmitting || selectedFiles.length >= MAX_FILES}
                                className="hidden"
                            />
                        </label>

                        {selectedFiles.length > 0 && (
                            <div className="space-y-1.5">
                                {selectedFiles.map((file, idx) => (
                                    <div
                                        key={`${file.name}-${idx}`}
                                        className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-1.5"
                                    >
                                        <span className="truncate text-xs text-foreground">
                                            {file.name} (
                                            {Math.max(1, Math.round(file.size / 1024))} KB)
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveFile(idx)}
                                            disabled={isSubmitting}
                                            className="ml-2 text-muted-foreground hover:text-destructive"
                                            aria-label={`Remove ${file.name}`}
                                        >
                                            <Trash2 className="size-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {isSubmitting && selectedFiles.length > 0 && (
                            <div className="space-y-1">
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full bg-primary transition-all duration-200"
                                        style={{ width: `${uploadProgress}%` }}
                                    />
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    Uploading private evidence… {uploadProgress}%
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                            disabled={isSubmitting}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={isSubmitting}
                            className="gap-1.5"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="size-3.5 animate-spin" />
                                    Submitting…
                                </>
                            ) : (
                                "Submit Complaint"
                            )}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}
