import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
  VehicleAssistantRequest,
  VehicleAssistantResponse,
} from "@/types/user/vehicleAssistant";

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

export const vehicleAssistantService = {
  async analyzeProblem(
    payload: VehicleAssistantRequest
  ): Promise<VehicleAssistantResponse> {
    const response = await apiClient.post<ApiEnvelope<VehicleAssistantResponse>>(
      API_ROUTES.AI.VEHICLE_ASSISTANT,
      payload
    );
    return response.data.data;
  },
};

