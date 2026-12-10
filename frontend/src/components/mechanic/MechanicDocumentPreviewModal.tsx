import React, { useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatDocumentTypeLabel,
  formatMimeTypeBadge,
  getDocumentStatusMeta,
} from "@/utils/mechanicApplicationDisplay";

export interface PreviewableDocumentData {
  documentType: string;
  originalName: string;
  mimeType: string;
  verificationStatus: "pending" | "verified" | "rejected";
  rejectionReason?: string;
  uploadedAt?: string;
  previewSupported: boolean;
  url: string;
}

interface MechanicDocumentPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  error: string | null;
  document: PreviewableDocumentData | null;
  onRetry?: () => void;
}

function isImageMimeType(mimeType?: string): boolean {
  const normalized = (mimeType ?? "").toLowerCase();
  return normalized.startsWith("image/");
}

function isPdfMimeType(mimeType?: string): boolean {
  return (mimeType ?? "").toLowerCase() === "application/pdf";
}

export const MechanicDocumentPreviewModal: React.FC<
  MechanicDocumentPreviewModalProps
> = ({ open, onOpenChange, loading, error, document, onRetry }) => {
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setImageLoadFailed(false);
    }
    onOpenChange(nextOpen);
  };

  const statusMeta = getDocumentStatusMeta(document?.verificationStatus);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col border-border bg-card text-foreground">
        <DialogHeader className="border-b border-border pb-3 pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FileText className="h-4 w-4 text-primary" />
              {formatDocumentTypeLabel(document?.documentType)}
            </DialogTitle>

            {document?.mimeType && (
              <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                {formatMimeTypeBadge(document.mimeType)}
              </span>
            )}

            {document && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            )}
          </div>

          <DialogDescription className="break-all text-xs text-muted-foreground">
            {document?.originalName ?? "Loading document metadata..."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-[260px] flex-1 overflow-auto py-2">
          {loading ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-xs">Generating secure temporary preview...</p>
            </div>
          ) : error ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
              <AlertTriangle className="h-8 w-8 text-destructive" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-destructive">
                  Unable to load document preview
                </p>
                <p className="text-xs text-muted-foreground">{error}</p>
              </div>
              {onRetry && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onRetry}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </Button>
              )}
            </div>
          ) : !document || !document.url ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-muted/20 p-6 text-center">
              <FileText className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium">Document unavailable</p>
              <p className="text-xs text-muted-foreground">
                No file preview URL could be resolved for this document.
              </p>
            </div>
          ) : !document.previewSupported || imageLoadFailed ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-muted/20 p-6 text-center">
              <FileText className="h-8 w-8 text-muted-foreground" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  Inline preview is unavailable for this file
                </p>
                <p className="text-xs text-muted-foreground">
                  Format: {document.mimeType || "Unknown"}
                </p>
              </div>
              <a
                href={document.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open / Download File
              </a>
            </div>
          ) : isImageMimeType(document.mimeType) ? (
            <div className="flex items-center justify-center rounded-xl border border-border bg-background/60 p-3">
              <img
                src={document.url}
                alt={document.originalName}
                onError={() => setImageLoadFailed(true)}
                className="max-h-[60vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          ) : isPdfMimeType(document.mimeType) ? (
            <div className="space-y-2">
              <iframe
                title={document.originalName}
                src={document.url}
                className="h-[60vh] w-full rounded-xl border border-border bg-background"
              />
              <p className="text-[11px] text-muted-foreground">
                If the PDF preview does not display in your browser, use{" "}
                <a
                  href={document.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary underline underline-offset-4"
                >
                  Open in New Tab
                </a>
                .
              </p>
            </div>
          ) : (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-muted/20 p-6 text-center">
              <FileText className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium">Unsupported preview format</p>
              <a
                href={document.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open / Download File
              </a>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border pt-3 flex-row justify-between sm:justify-between gap-2">
          {document?.url ? (
            <a
              href={document.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in New Tab
            </a>
          ) : (
            <span />
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

