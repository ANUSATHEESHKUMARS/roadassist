import type { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js";
import type { EmergencyPaymentAllocation } from "../User/entities/EmergencyPaymentAllocation.js";
import type { AllocationSettlementStatus } from "../User/Types/BookingTypes.js";

export interface UpdateEmergencyAllocationSettlementStatusInput {
    allocationId: string;
    expectedStatuses: AllocationSettlementStatus[];
    settlementStatus: AllocationSettlementStatus;
    settledAt?: Date | undefined;
}

export interface IEmergencyPaymentAllocationRepository {
    create(
        allocation: EmergencyPaymentAllocation,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation>;

    findById(
        allocationId: string,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null>;

    findByEmergencyPaymentId(
        emergencyPaymentId: string,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null>;

    findByEmergencyRequestId(
        emergencyRequestId: string,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null>;

    updateSettlementStatus(
        input: UpdateEmergencyAllocationSettlementStatusInput,
        transaction?: ITransactionContext
    ): Promise<EmergencyPaymentAllocation | null>;
}

