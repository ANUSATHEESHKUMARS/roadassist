import type { IMechanicCategoryRepository } from "../../domain/repositories/admin/IMechanicCategoryRepository.js";

export interface MechanicCategoryLookupEntry {
    name: string;
    subcategories: ReadonlyMap<string, string>;
}

export type MechanicCategoryLookupMap = ReadonlyMap<
    string,
    MechanicCategoryLookupEntry
>;

export class MechanicCategoryLookupService {
    constructor(
        private readonly mechanicCategoryRepository: IMechanicCategoryRepository
    ) {}

    async getLookupMap(): Promise<MechanicCategoryLookupMap> {
        const categories = await this.mechanicCategoryRepository.findAll(true);
        const map = new Map<string, MechanicCategoryLookupEntry>();

        for (const category of categories) {
            if (!category.id) continue;
            const subMap = new Map<string, string>();
            for (const sub of category.subcategories ?? []) {
                if (sub.id) {
                    subMap.set(sub.id, sub.name);
                }
            }
            map.set(category.id, {
                name: category.name,
                subcategories: subMap,
            });
        }

        return map;
    }
}

