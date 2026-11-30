import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
    SafeMechanicBankAccount,
    UpsertMechanicBankPayload,
} from "@/types/mechanic/mechanicBank";
import type { CommonResponse } from "@/types/mechanic/mechanicSchedule";

export const mechanicBankService = {
    async getMyBankDetails(): Promise<SafeMechanicBankAccount | null> {
        const response = await apiClient.get<
            CommonResponse<SafeMechanicBankAccount | null>
        >(API_ROUTES.MECHANIC.BANK_DETAILS);
        return response.data.data ?? null;
    },

    async submitBankDetails(
        payload: UpsertMechanicBankPayload
    ): Promise<SafeMechanicBankAccount> {
        const response = await apiClient.post<
            CommonResponse<SafeMechanicBankAccount>
        >(API_ROUTES.MECHANIC.BANK_DETAILS, payload);
        if (!response.data.data) {
            throw new Error("Unable to submit bank details");
        }
        return response.data.data;
    },

    async updateBankDetails(
        payload: UpsertMechanicBankPayload
    ): Promise<SafeMechanicBankAccount> {
        const response = await apiClient.put<
            CommonResponse<SafeMechanicBankAccount>
        >(API_ROUTES.MECHANIC.BANK_DETAILS, payload);
        if (!response.data.data) {
            throw new Error("Unable to update bank details");
        }
        return response.data.data;
    },
};

