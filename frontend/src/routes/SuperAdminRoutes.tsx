import type { RouteObject } from "react-router-dom";

import ProtectedRoute from "./ProtectedRoutes";
import RoleRoute from "./RoleRoutes";

import SuperAdminLayout from "@/layouts/SuperAdminLayout";
import AdminManagementPage from "@/pages/superAdmin/AdminMangementPage";
import SuperAdminApplicationsPage from "@/pages/superAdmin/SuperAdminApplicationsPage";
import SuperAdminRevenuePage from "@/pages/superAdmin/SuperAdminRevenuePage";
import SuperAdminSubscriptionPlansPage from "@/pages/superAdmin/SuperAdminSubscriptionPlansPage";
import SuperAdminSubscriptionPaymentsPage from "@/pages/superAdmin/SuperAdminSubscriptionPaymentsPage";
import SuperAdminUserSubscriptionsPage from "@/pages/superAdmin/SuperAdminUserSubscriptionsPage";

export const superAdminRoutes: RouteObject[] = [
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RoleRoute allowedRoles={["superadmin"]} />,
        children: [
          {
            path: "/superadmin",
            element: <SuperAdminLayout />,
            children: [
              {
                path: "admins",
                element: <AdminManagementPage />,
              },
              {
                path: "admin-applications",
                element: <SuperAdminApplicationsPage />,
              },
              {
                path: "subscription-plans",
                element: <SuperAdminSubscriptionPlansPage />,
              },
              {
                path: "subscription-payments",
                element: <SuperAdminSubscriptionPaymentsPage />,
              },
              {
                path: "user-subscriptions",
                element: <SuperAdminUserSubscriptionsPage />,
              },
              {
                path: "revenue",
                element: <SuperAdminRevenuePage />,
              },
            ],
          },
        ],
      },
    ],
  },
];