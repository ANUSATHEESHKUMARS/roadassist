import type { RouteObject } from "react-router-dom";

import ProtectedRoute from "./ProtectedRoutes";
import RoleRoute from "./RoleRoutes";

import MechanicDashboardPage from "@/pages/mechanic/MechanicDashboardPage";
import MechanicServiceRequestsPage from "@/pages/mechanic/MechanicServiceRequestsPage";
import MechanicAcceptedRequestPage from "@/pages/mechanic/MechanicAcceptedRequestPage";
import { MechanicLayout } from "@/components/mechanic/MechanicLayout";
import { MechanicSchedulePage } from "@/pages/mechanic/MechanicScedulePage";
import { MechanicScheduleSuccessPage } from "@/pages/mechanic/MechanicScheduleSuccessPage";
import { MechanicServiceLocationPage } from "@/pages/mechanic/MechanicServiceLocation";
import MechanicBookingsPage from "@/pages/mechanic/MechanicBookingsPage";
import MechanicBookingDetailsPage from "@/pages/mechanic/MechanicBookingDetailsPage";
import EmergencyServiceReportPage from "@/pages/common/EmergencyServiceReportPage";
import MechanicProfilePage from "@/pages/mechanic/MechanicProfilePage";
import MechanicBankDetailsPage from "@/pages/mechanic/MechanicBankDetailsPage";
import MechanicWalletPage from "@/pages/mechanic/MechanicWalletPage";
import MechanicReviewsPage from "@/pages/mechanic/MechanicReviewsPage";
import MechanicComplaintsPage from "@/pages/mechanic/MechanicComplaintsPage";
import { MechanicOnboardingRoute } from "./MechanicOnboardingRoute";

export const mechanicRoutes: RouteObject[] = [
    {
        element: <ProtectedRoute />,
        children: [
            {
                element: <RoleRoute allowedRoles={["user", "mechanic"]} />,
                children: [
                    {
                        path: "/mechanic/onboarding",
                        element: <MechanicOnboardingRoute />,
                    },
                ],
            },

            {
                element: <RoleRoute allowedRoles={["mechanic"]} />,
                children: [
                    {
                        element: <MechanicLayout />,
                        children: [
                            {
                                path: "/mechanic/dashboard",
                                element: <MechanicDashboardPage />,
                            },
                            {
                                path: "/mechanic/service-requests",
                                element: <MechanicServiceRequestsPage />,
                            },
                            {
                                path: "/mechanic/emergency-requests/:requestId",
                                element: <MechanicAcceptedRequestPage />,
                            },
                            {
                                path: "/mechanic/emergency-requests/:requestId/report",
                                element: <EmergencyServiceReportPage portal="mechanic" />,
                            },
                            {
                                path:"/mechanic/schedule",
                                element:<MechanicSchedulePage/>
                            },
                            {
                                path:"/mechanic/schedule/success",
                                element:<MechanicScheduleSuccessPage/>
                            },
                            {
                                path:"/mechanic/bookings",
                                element:<MechanicBookingsPage/>
                            },
                            {
                                path:"/mechanic/bookings/:bookingId",
                                element:<MechanicBookingDetailsPage/>
                            },
                            {
                                path:"/mechanic/service-location",
                                element:<MechanicServiceLocationPage/>
                            },
                            {
                                path: "/mechanic/profile",
                                element: <MechanicProfilePage />
                            },
                            {
                                path: "/mechanic/bank-details",
                                element: <MechanicBankDetailsPage />
                            },
                            {
                                path: "/mechanic/wallet",
                                element: <MechanicWalletPage />
                            },
                            {
                                path: "/mechanic/reviews",
                                element: <MechanicReviewsPage />
                            },
                            {
                                path: "/mechanic/complaints",
                                element: <MechanicComplaintsPage />
                            }
                        ],
                    },
                ],
            },
        ],
    },
];

