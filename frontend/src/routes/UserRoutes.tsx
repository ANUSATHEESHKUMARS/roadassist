

import { Navigate } from "react-router-dom";
import type { RouteObject } from "react-router-dom";

import ProtectedRoute from "./ProtectedRoutes";
import RoleRoute from "./RoleRoutes";

import UserDashboardPage from "@/pages/user/UserDashboardPage";
import MyVehiclesPage from "@/components/layout/user/MyVehiclePage";
import AddVehiclePage from "@/components/layout/user/AddVehiclePage";
import EditVehiclePage from "@/components/layout/user/EditVehiclePage";
import VehicleDetailsPage from "@/pages/user/VehicleDetail";
import { UserLayout } from "@/components/layout/user/UserLayout";
import MechanicApplicationStatusPage from "@/pages/mechanic/MechanicApplicationStatusPage";
import UserAdminApplicationPage from "@/pages/user/UserAdminApplicationPage";
import EmergencyRequestPage from "@/pages/user/EmergencyRequestPage";
import EmergencyRequestStatusPage from "@/pages/user/EmergencyRequestStatusPage";
import UserEmergencyRequestsListPage from "@/pages/user/UserEmergencyRequestsListPage";
import CustomerBookingsPage from "@/pages/user/CustomerBookingsPage";
import BookingDetailsPage from "@/pages/user/BookingDetailsPage";
import ScheduledBookingPage from "@/pages/user/ScheduledBookingPage";
import EmergencyServiceReportPage from "@/pages/common/EmergencyServiceReportPage";
import VehicleAssistantPage from "@/pages/user/VehicleAssistantPage";
import UserReviewReportsPage from "@/pages/user/UserReviewReportsPage";
import UserSubscriptionPage from "@/pages/user/UserSubscriptionPage";
import UserComplaintsPage from "@/pages/user/UserComplaintsPage";
import MechanicOnboardingPage from "@/pages/mechanic/mechanicOnboardingPage";
export const userRoutes: RouteObject[] = [
    {
        element: <ProtectedRoute />,
        children: [
            {
                element: <RoleRoute allowedRoles={["user"]} />,
                children: [
                    {
                        path: "/user",
                        element: <UserLayout />,
                        children: [
                            {
                                index: true,
                                element: <Navigate to="/user/dashboard" replace />,
                            },
                            {
                                path: "dashboard",
                                element: <UserDashboardPage />,
                            },
                            {
                                path: "vehicles",
                                element: <MyVehiclesPage />,
                            },
                            {
                                path: "vehicles/add",
                                element: <AddVehiclePage />,
                            },
                            {
                                path: "vehicles/:vehicleId",
                                element: <VehicleDetailsPage />,
                            },
                            {
                                path: "vehicles/:vehicleId/edit",
                                element: <EditVehiclePage />,
                            },
                            {
                                path: "mechanic-application",
                                element: <MechanicApplicationStatusPage />,
                            },
                            {
                                path:"mechanic-onboarding",
                                element:<MechanicOnboardingPage/>
                            },
                            {
                                path: "admin-application",
                                element: <UserAdminApplicationPage />,
                            },
                            {
                                path: "emergency",
                                element: <EmergencyRequestPage />,
                            },
                            {
                                path: "emergency-requests",
                                element: <UserEmergencyRequestsListPage />,
                            },
                            {
                                path: "emergency-requests/:requestId",
                                element: <EmergencyRequestStatusPage />,
                            },
                            {
                                path: "emergency-requests/:requestId/report",
                                element: <EmergencyServiceReportPage portal="user" />,
                            },
                            {
                                path: "bookings",
                                element: <CustomerBookingsPage />,
                            },
                            {
                                path: "bookings/:bookingId",
                                element: <BookingDetailsPage />,
                            },
                            {
                                path: "book-service",
                                element: <ScheduledBookingPage />,
                            },
                            {
                                path: "ai-assistant",
                                element: <VehicleAssistantPage />,
                            },
                            {
                                path: "review-reports",
                                element: <UserReviewReportsPage />,
                            },
                            {
                                path: "subscription",
                                element: <UserSubscriptionPage />,
                            },
                            {
                                path: "complaints",
                                element: <UserComplaintsPage />,
                            },
                        ],
                    },
                ],
            },
        ],
    },
];