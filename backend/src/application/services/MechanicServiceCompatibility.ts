import { MechanicApplication } from "../../domain/User/entities/MechanicApplication.js";
import { MechanicCategory } from "../../domain/User/entities/MechanicCategory.js";

function normalizeServiceText(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeServiceSlug(value: string): string {
    return value.trim().toLowerCase().replace(/[\s_]+/g, "-");
}

export class MechanicServiceCompatibility {
    /**
     * Verifies whether an approved mechanic application supports the requested
     * vehicle type (exact case-insensitive match against supportedVehicleTypes).
     */
    static supportsVehicleType(
        app: MechanicApplication,
        vehicleType: string
    ): boolean {
        const target = vehicleType.trim().toLowerCase();
        if (!target) {
            return false;
        }
        return app.supportedVehicleTypes.some(
            (type) => type.trim().toLowerCase() === target
        );
    }

    static offersService(
        app: MechanicApplication,
        requestedServiceType: string,
        categories: MechanicCategory[] = []
    ): boolean {
        const targetText = normalizeServiceText(requestedServiceType);
        const targetSlug = normalizeServiceSlug(requestedServiceType);

        if (!targetText || categories.length === 0 || app.specializations.length === 0) {
            return false;
        }

        const categoryMap = new Map(
            categories
                .filter((cat) => cat.id && cat.isActive)
                .map((cat) => [cat.id!, cat])
        );

        for (const spec of app.specializations) {
            const category = categoryMap.get(spec.categoryId);
            if (!category) {
                continue;
            }

            const approvedSubIds = new Set(
                spec.subcategories
                    .filter((sub) => sub.verificationStatus === "approved")
                    .map((sub) => sub.subcategoryId)
            );

            if (approvedSubIds.size === 0) {
                continue;
            }

            const activeApprovedSubcategories = category.subcategories.filter(
                (subcategory) =>
                    subcategory.isActive &&
                    subcategory.id !== undefined &&
                    approvedSubIds.has(subcategory.id)
            );

            if (activeApprovedSubcategories.length === 0) {
                continue;
            }

            if (
                normalizeServiceText(category.name) === targetText ||
                normalizeServiceSlug(category.slug) === targetSlug
            ) {
                return true;
            }

            for (const subcategory of activeApprovedSubcategories) {
                if (
                    normalizeServiceText(subcategory.name) === targetText ||
                    normalizeServiceSlug(subcategory.slug) === targetSlug
                ) {
                    return true;
                }
            }
        }

        return false;
    }
}

