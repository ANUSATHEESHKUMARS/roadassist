import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type {
  MechanicDashboardData,
  MechanicRevenueRange,
} from "@/types/mechanic/dashboard";

interface MechanicDashboardApiEnvelope {
  success: boolean;
  message?: string;
  data: MechanicDashboardData;
}

export const mechanicDashboardService = {
  async getDashboard(
    range: MechanicRevenueRange = "6m",
    signal?: AbortSignal
  ): Promise<MechanicDashboardData> {
    const response = await apiClient.get<MechanicDashboardApiEnvelope>(
      API_ROUTES.MECHANIC.DASHBOARD,
      {
        params: { range },
        signal,
      }
    );

    if (!response.data?.success || !response.data?.data) {
      throw new Error(
        response.data?.message || "Unable to load mechanic dashboard data."
      );
    }

    return response.data.data;
  },
};

