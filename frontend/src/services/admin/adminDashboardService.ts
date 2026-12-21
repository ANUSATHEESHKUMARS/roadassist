import apiClient from "@/services/apiClient";
import API_ROUTES from "@/services/apiRoutes";
import type { AdminDashboardData } from "@/types/admin/dashboard";

interface AdminDashboardApiEnvelope {
  success: boolean;
  message?: string;
  data: AdminDashboardData;
}

export const adminDashboardService = {
  async getDashboard(signal?: AbortSignal): Promise<AdminDashboardData> {
    const response = await apiClient.get<AdminDashboardApiEnvelope>(
      API_ROUTES.ADMIN.DASHBOARD,
      signal ? { signal } : undefined
    );

    if (!response.data?.success || !response.data?.data) {
      throw new Error(
        response.data?.message || "Unable to load Admin Dashboard data."
      );
    }

    return response.data.data;
  },
};

