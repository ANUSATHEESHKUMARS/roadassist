import type { EvaluatedDisciplinaryAction } from "../../application/services/MechanicDisciplinaryPolicyService.js";
import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { MechanicApplication } from "../User/entities/MechanicApplication.js";

export interface IMechanicDisciplinaryRepository {
    findByUserId(
        userId: string,
        transaction?: ITransactionContext
    ): Promise<MechanicApplication | null>;

    applyDisciplinaryViolationAtomic(params: {
        mechanicId: string;
        adminId: string;
        reason: string;
        now: Date;
        transaction?: ITransactionContext;
    }): Promise<{
        application: MechanicApplication;
        evaluation: EvaluatedDisciplinaryAction;
    } | null>;
}

