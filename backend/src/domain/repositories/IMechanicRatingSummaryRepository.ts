import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { MechanicRatingSummary } from "../User/entities/MechanicRatingSummary.js";

export interface IMechanicRatingSummaryRepository {
    findByMechanicId(
        mechanicId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicRatingSummary | null>;

    findByMechanicIds(
        mechanicIds: readonly string[]
    ): Promise<Map<string, MechanicRatingSummary>>;

    upsertSummary(
        summary: MechanicRatingSummary,
        transaction?: ITransactionContext
    ): Promise<MechanicRatingSummary>;
}

