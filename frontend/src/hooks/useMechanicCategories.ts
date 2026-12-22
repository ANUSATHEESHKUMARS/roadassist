
import { useCallback, useEffect, useState } from "react";

import { mechanicCategoryService } from "@/services/admin/mechanicCategoryService";

import type {
    MechanicCategory,
    CreateMechanicCategoryDto,
    UpdateMechanicCategoryDto,
    UpdateMechanicCategoryStatusDto,
} from "@/types/admin/mechanicCategory.types";

export interface UseMechanicCategoriesOptions {
    initialIncludeInactive?: boolean;
    autoFetch?: boolean;
}

export const useMechanicCategories = (
    options?: UseMechanicCategoriesOptions
) => {
    const initialIncludeInactive = options?.initialIncludeInactive ?? true;
    const autoFetch = options?.autoFetch ?? true;

    const [categories, setCategories] = useState<MechanicCategory[]>([]);

    const [loading, setLoading] = useState<boolean>(autoFetch);

    const [error, setError] = useState<string | null>(null);

    const [includeInactive, setIncludeInactive] = useState<boolean>(
        initialIncludeInactive
    );

    const fetchCategories = useCallback(async (
        showInactive = true
    ) => {
        try {
            setLoading(true);
            setError(null);

            const data = await mechanicCategoryService.getAll(showInactive);

            setCategories(data);
            setIncludeInactive(showInactive);

        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Failed to fetch mechanic categories";

            setError(message);

            throw error;

        } finally {
            setLoading(false);
        }
    }, []);

    // Create category
    const createCategory = async (
        dto: CreateMechanicCategoryDto
    ) => {
        try {
            setError(null);

            const newCategory =
                await mechanicCategoryService.create(dto);

            setCategories((prev) => {
                if (!includeInactive && !newCategory.isActive) {
                    return prev;
                }

                return [newCategory, ...prev];
            });

            return newCategory;

        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Failed to create mechanic category";

            setError(message);
            throw error;
        }
    };

    // Update category
    const updateCategory = async (
        id: string,
        dto: UpdateMechanicCategoryDto
    ) => {
        try {
            setError(null);

            const updatedCategory =
                await mechanicCategoryService.update(id, dto);

            setCategories((prev) => {
                if (!includeInactive && !updatedCategory.isActive) {
                    return prev.filter((category) => category.id !== id);
                }

                return prev.map((category) =>
                    category.id === id ? updatedCategory : category
                );
            });

            return updatedCategory;

        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Failed to update mechanic category";

            setError(message);
            throw error;
        }
    };

    // Activate / Deactivate category
    const updateCategoryStatus = async (
        id: string,
        dto: UpdateMechanicCategoryStatusDto
    ) => {
        try {
            setError(null);

            const updatedCategory =
                await mechanicCategoryService.updateStatus(id, dto);

            setCategories((prev) => {
                if (!includeInactive && !updatedCategory.isActive) {
                    return prev.filter((category) => category.id !== id);
                }

                const exists = prev.some((category) => category.id === id);

                if (exists) {
                    return prev.map((category) =>
                        category.id === id ? updatedCategory : category
                    );
                }

                return [updatedCategory, ...prev];
            });
            return updatedCategory;

        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Failed to update category status";

            setError(message);
            throw error;
        }
    };

    // Initial fetch
    useEffect(() => {
        if (!autoFetch) {
            return;
        }
        let cancelled = false;

        const loadInitialCategories = async () => {
            try {
                const data = await mechanicCategoryService.getAll(
                    initialIncludeInactive
                );
                if (!cancelled) {
                    setCategories(data);
                    setIncludeInactive(initialIncludeInactive);
                    setError(null);
                }
            } catch (err) {
                if (!cancelled) {
                    const message =
                        err instanceof Error
                            ? err.message
                            : "Failed to fetch mechanic categories";
                    setError(message);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void loadInitialCategories();

        return () => {
            cancelled = true;
        };
    }, [autoFetch, initialIncludeInactive]);

    return {
        categories,
        loading,
        error,
        includeInactive,
        fetchCategories,
        createCategory,
        updateCategory,
        updateCategoryStatus,
    };
};
