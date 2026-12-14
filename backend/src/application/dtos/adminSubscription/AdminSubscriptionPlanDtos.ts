import type { SubscriptionPlanCurrency } from "../../../domain/adminSubscription/AdminSubscriptionPlan.js";

export interface CreateAdminSubscriptionPlanDTO {
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    durationDays: number;
    isActive?: boolean;
}

export interface UpdateAdminSubscriptionPlanDTO {
    name?: string;
    description?: string;
    clearDescription?: boolean;
    pricePaise?: number;
    durationDays?: number;
}

export interface UpdateAdminSubscriptionPlanStatusDTO {
    isActive: boolean;
}

export interface AdminSubscriptionPlanResponseDTO {
    id: string;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: SubscriptionPlanCurrency;
    durationDays: number;
    isActive: boolean;
    createdBy: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface PublicAdminSubscriptionPlanDTO {
    id: string;
    code: string;
    name: string;
    description?: string;
    pricePaise: number;
    currency: SubscriptionPlanCurrency;
    durationDays: number;
}

