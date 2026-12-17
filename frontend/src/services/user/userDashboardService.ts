import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type { UserDashboardData } from "@/types/user/dashboard";

interface UserDashboardApiEnvelope {
  success: boolean;
  message?: string;
  data: UserDashboardData;
}

export const userDashboardService = {
  async getDashboard(): Promise<UserDashboardData> {
    const response = await apiClient.get<UserDashboardApiEnvelope>(
      API_ROUTES.USER.DASHBOARD
    );

    if (!response.data?.success || !response.data?.data) {
      throw new Error(
        response.data?.message || "Unable to load user dashboard data."
      );
    }

    return response.data.data;
  },
};
