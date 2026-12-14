import type { AdminSubscriptionPaymentRecordDTO } from "../../dtos/adminSubscription/AdminSubscriptionDtos.ts";
import type {
    SuperAdminAdminActionResponseDTO,
    SuperAdminAdminDetailDTO,
    SuperAdminAdminSubscriptionStatsDTO,
    SuperAdminSubscriptionPaymentDetailDTO,
    SuperAdminSubscriptionPaymentListResponseDTO,
} from "../../dtos/superadmin/SuperAdminSubscriptionDtos.ts";

export interface IGetSuperAdminSubscriptionStatsUseCase {
    execute(actorUserId: string): Promise<SuperAdminAdminSubscriptionStatsDTO>;
}

export interface IGetSuperAdminAdminDetailsUseCase {
    execute(
        actorUserId: string,
        targetUserId: string
    ): Promise<SuperAdminAdminDetailDTO>;
}

export interface IGetSuperAdminAdminPaymentsUseCase {
    execute(
        actorUserId: string,
        targetUserId: string,
        rawPage?: unknown,
        rawLimit?: unknown
    ): Promise<{
        payments: AdminSubscriptionPaymentRecordDTO[];
        pagination: {
            currentPage: number;
            totalPage: number;
            totalRecords: number;
            pageSize: number;
        };
    }>;
}

export interface ISuspendAdminUseCase {
    execute(
        actorUserId: string,
        targetUserId: string,
        rawInput: unknown
    ): Promise<SuperAdminAdminActionResponseDTO>;
}

export interface IRestoreAdminUseCase {
    execute(
        actorUserId: string,
        targetUserId: string,
        rawInput: unknown
    ): Promise<SuperAdminAdminActionResponseDTO>;
}

export interface IGetSuperAdminSubscriptionPaymentsUseCase {
    execute(
        actorUserId: string,
        rawQuery: unknown
    ): Promise<SuperAdminSubscriptionPaymentListResponseDTO>;
}

export interface IGetSuperAdminSubscriptionPaymentDetailsUseCase {
    execute(
        actorUserId: string,
        paymentId: string
    ): Promise<SuperAdminSubscriptionPaymentDetailDTO>;
}

