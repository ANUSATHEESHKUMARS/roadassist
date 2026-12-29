import React from "react";
import { AlertTriangle, FileText, ShieldCheck } from "lucide-react";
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
    ADMIN_PARTNER_TERMS_VERSION,
    type AdminPartnerTermsDocument,
} from "@/constants/adminPartnerTerms";

interface AdminPartnerTermsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    termsDocument: AdminPartnerTermsDocument | null;
    serverTermsVersion?: string;
    accepted: boolean;
    onAccept: () => void;
    disabled?: boolean;
}

export const AdminPartnerTermsDialog: React.FC<
    AdminPartnerTermsDialogProps
> = ({
    open,
    onOpenChange,
    termsDocument,
    serverTermsVersion,
    accepted,
    onAccept,
    disabled = false,
}) => {
    const displayedVersion =
        serverTermsVersion?.trim() || termsDocument?.version || "Unavailable";
    const isVersionMatched = Boolean(
        termsDocument &&
            serverTermsVersion?.trim() === termsDocument.version
    );

    const handleAcceptClick = () => {
        if (!isVersionMatched || disabled) {
            return;
        }
        onAccept();
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[88vh] w-full flex-col gap-0 overflow-hidden border border-border bg-card p-0 text-foreground sm:max-w-2xl">
                <DialogHeader className="border-b border-border px-5 pt-5 pb-4 pr-12 sm:px-6 sm:pt-6">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                            <FileText className="h-3 w-3" aria-hidden="true" />
                            <span>Version: {displayedVersion}</span>
                        </span>
                        {termsDocument && isVersionMatched && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                                Draft Terms for Review
                            </span>
                        )}
                    </div>
                    <DialogTitle className="mt-1 text-base font-semibold text-foreground sm:text-lg">
                        {termsDocument?.title ??
                            "RoadAssist Admin Partner Terms & Conditions"}
                    </DialogTitle>
                    <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
                        {termsDocument?.subtitle ??
                            "Active terms version verification failed. Application acceptance is currently blocked."}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                    {!isVersionMatched || !termsDocument ? (
                        <div
                            className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive flex items-start gap-2.5"
                            role="alert"
                        >
                            <AlertTriangle
                                className="mt-0.5 h-4 w-4 shrink-0"
                                aria-hidden="true"
                            />
                            <div className="space-y-1">
                                <p className="font-semibold">
                                    Terms Version Mismatch Detected
                                </p>
                                <p className="leading-relaxed">
                                    The server-configured terms version (
                                    <strong className="font-mono">
                                        {displayedVersion}
                                    </strong>
                                    ) does not match the client terms document (
                                    <strong className="font-mono">
                                        {ADMIN_PARTNER_TERMS_VERSION}
                                    </strong>
                                    ). Terms acceptance and application
                                    submission are blocked until both versions
                                    match.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                                {termsDocument.draftNotice}
                            </div>

                            <div className="space-y-3">
                                {termsDocument.sections.map((section) => (
                                    <section
                                        key={section.id}
                                        className="rounded-lg border border-border bg-background/60 p-4 space-y-2"
                                    >
                                        <h3 className="text-xs font-semibold text-foreground sm:text-sm">
                                            {section.title}
                                        </h3>
                                        <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
                                            {section.points.map(
                                                (point, index) => (
                                                    <li key={index}>{point}</li>
                                                )
                                            )}
                                        </ul>
                                    </section>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                <DialogFooter className="mx-0 mb-0 flex flex-col-reverse gap-2 border-t border-border bg-muted/40 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <p className="text-[11px] text-muted-foreground">
                        {isVersionMatched
                            ? accepted
                                ? `Accepted for ${displayedVersion}`
                                : `Accepting binds version ${displayedVersion} to your submission.`
                            : "Submission blocked due to version mismatch."}
                    </p>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            className="border-border text-xs cursor-pointer"
                        >
                            Close
                        </Button>
                        {isVersionMatched && (
                            <Button
                                type="button"
                                disabled={disabled}
                                onClick={handleAcceptClick}
                                className="gap-1.5 text-xs cursor-pointer"
                            >
                                <ShieldCheck
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                                <span>
                                    {accepted
                                        ? "Terms Accepted"
                                        : "Accept Terms"}
                                </span>
                            </Button>
                        )}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

