import type { MechanicCategory } from "@/types/admin/mechanicCategory.types";

export type SpecializationVerificationStatus =
  | "pending"
  | "approved"
  | "rejected";

export type DocumentVerificationStatus =
  | "pending"
  | "verified"
  | "rejected";

export interface RawSpecializationSubcategory {
  subcategoryId?: string;
  subcategoryName?: string;
  name?: string;
  verificationStatus?: SpecializationVerificationStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  reviewHistory?: Array<{
    decision: "approved" | "rejected";
    reviewedBy: string;
    reviewedAt: string;
    rejectionReason?: string;
  }>;
}

export interface RawSpecializationEntry {
  categoryId?: string;
  categoryName?: string;
  name?: string;
  subcategories?: Array<string | RawSpecializationSubcategory>;
}

export interface ResolvedSpecializationSubcategory {
  subcategoryId: string;
  subcategoryName: string;
  verificationStatus: SpecializationVerificationStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  reviewHistory?: RawSpecializationSubcategory["reviewHistory"];
}

export interface ResolvedSpecializationGroup {
  categoryId: string;
  categoryName: string;
  subcategories: ResolvedSpecializationSubcategory[];
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  id_proof: "Government Identification",
  mechanic_certificate: "Mechanic Certificate",
  trade_license: "Trade License",
};

export function formatDocumentTypeLabel(documentType?: string): string {
  if (!documentType) return "Submitted Document";
  const mapped = DOCUMENT_TYPE_LABELS[documentType];
  if (mapped) return mapped;
  return documentType
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatMimeTypeBadge(mimeType?: string): string {
  if (!mimeType) return "FILE";
  const normalized = mimeType.toLowerCase();
  if (normalized === "application/pdf") return "PDF";
  if (normalized === "image/jpeg" || normalized === "image/jpg") return "JPEG";
  if (normalized === "image/png") return "PNG";
  if (normalized === "image/webp") return "WEBP";
  if (normalized === "image/avif") return "AVIF";
  const slashIdx = normalized.indexOf("/");
  return (slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized).toUpperCase();
}

export function getDocumentStatusMeta(
  status?: string
): {
  label: string;
  badgeClass: string;
} {
  if (status === "verified") {
    return {
      label: "Verified",
      badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    };
  }
  if (status === "rejected") {
    return {
      label: "Rejected",
      badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    };
  }
  return {
    label: "Pending",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  };
}

export function getSpecializationStatusMeta(
  status?: SpecializationVerificationStatus
): {
  label: string;
  badgeClass: string;
} {
  if (status === "approved") {
    return {
      label: "Approved",
      badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    };
  }
  if (status === "rejected") {
    return {
      label: "Rejected",
      badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    };
  }
  return {
    label: "Pending",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  };
}

export function resolveSpecializationDisplayGroups(
  specializations: Array<string | RawSpecializationEntry> | undefined,
  categories: MechanicCategory[] = []
): ResolvedSpecializationGroup[] {
  if (!Array.isArray(specializations) || specializations.length === 0) {
    return [];
  }

  return specializations
    .map((entry, idx): ResolvedSpecializationGroup | null => {
      if (typeof entry === "string") {
        const trimmed = entry.trim();
        if (!trimmed) return null;
        return {
          categoryId: `legacy_${idx}`,
          categoryName: trimmed,
          subcategories: [],
        };
      }

      if (!entry || typeof entry !== "object") {
        return null;
      }

      const categoryId = String(entry.categoryId ?? `cat_${idx}`);
      const matchedCategory = categories.find((cat) => cat.id === categoryId);
      const categoryName =
        entry.categoryName?.trim() ||
        entry.name?.trim() ||
        matchedCategory?.name ||
        categoryId;

      const rawSubs = Array.isArray(entry.subcategories)
        ? entry.subcategories
        : [];

      const subcategories: ResolvedSpecializationSubcategory[] = rawSubs
        .map((sub, subIdx): ResolvedSpecializationSubcategory | null => {
          if (typeof sub === "string") {
            const matchedSub = matchedCategory?.subcategories?.find(
              (item) => item.id === sub
            );
            return {
              subcategoryId: sub,
              subcategoryName: matchedSub?.name || sub,
              verificationStatus: "pending",
            };
          }

          if (!sub || typeof sub !== "object") {
            return null;
          }

          const subcategoryId = String(sub.subcategoryId ?? `sub_${subIdx}`);
          const matchedSub = matchedCategory?.subcategories?.find(
            (item) => item.id === subcategoryId
          );
          const subcategoryName =
            sub.subcategoryName?.trim() ||
            sub.name?.trim() ||
            matchedSub?.name ||
            subcategoryId;

          return {
            subcategoryId,
            subcategoryName,
            verificationStatus: sub.verificationStatus ?? "pending",
            ...(sub.reviewedBy !== undefined && { reviewedBy: sub.reviewedBy }),
            ...(sub.reviewedAt !== undefined && { reviewedAt: sub.reviewedAt }),
            ...(sub.rejectionReason !== undefined && {
              rejectionReason: sub.rejectionReason,
            }),
            ...(sub.reviewHistory !== undefined && {
              reviewHistory: sub.reviewHistory,
            }),
          };
        })
        .filter((s): s is ResolvedSpecializationSubcategory => Boolean(s));

      return {
        categoryId,
        categoryName,
        subcategories,
      };
    })
    .filter((group): group is ResolvedSpecializationGroup => Boolean(group));
}

