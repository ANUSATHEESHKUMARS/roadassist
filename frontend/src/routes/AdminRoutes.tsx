import type { RouteObject } from "react-router-dom";

import ProtectedRoute from "./ProtectedRoutes";
import RoleRoute from "./RoleRoutes";

import AdminLayout from "@/layouts/AdminLayout";
import AdminDashboardPage from "@/pages/admin/Dashboard";
import AdminUserPage from "@/pages/admin/AdminUserpage";
import MediaManagementPage from "@/pages/admin/MediaMangements";

import MechanicApplicationsPage from "@/pages/admin/AdminMechanicpage";
import MechanicCategoryPage from "@/pages/admin/MechanicCategoryPage";
import AdminBankVerificationPage from "@/pages/admin/AdminBankVerificationPage";
import AdminCommissionPage from "@/pages/admin/AdminCommissionPage";
import AdminJobMonitoringPage from "@/pages/admin/AdminJobMonitoringPage";
import AdminJobDetailsPage from "@/pages/admin/AdminJobDetailsPage";
import AdminReviewsPage from "@/pages/admin/AdminReviewsPage";
import AdminComplaintsPage from "@/pages/admin/AdminComplaintsPage";
import AdminSubscriptionPage from "@/pages/admin/AdminSubscriptionPage";
export const adminRoutes: RouteObject[] = [
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RoleRoute allowedRoles={["admin"]} />,
        children: [
          {
            path: "/admin",
            element: <AdminLayout />,
            children: [
              {
                index: true,
                element: <AdminDashboardPage />,
              },
              {
                path: "dashboard",
                element: <AdminDashboardPage />,
              },
              {
                path: "users",
                element: <AdminUserPage />,
              },
              {
                path: 'media',
                element: <MediaManagementPage />

              },
              {
                path: "mechanics",
                element: <MechanicApplicationsPage />
              },
              {
                path:"mechanic-categories",
                element:<MechanicCategoryPage/>
              },
              {
                path: "bank-verifications",
                element: <AdminBankVerificationPage />
              },
              {
                path: "commissions",
                element: <AdminCommissionPage />
              },
              {
                path: "jobs",
                element: <AdminJobMonitoringPage />
              },
              {
                path: "jobs/:jobType/:jobId",
                element: <AdminJobDetailsPage />
              },
              {
                path: "reviews",
                element: <AdminReviewsPage />
              },
              {
                path: "complaints",
                element: <AdminComplaintsPage />
              },
              {
                path: "subscription",
                element: <AdminSubscriptionPage />
              }
            ],
          },
        ],
      },
    ],
  },
];