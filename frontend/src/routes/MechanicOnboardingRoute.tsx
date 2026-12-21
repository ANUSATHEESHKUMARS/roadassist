import { Navigate } from "react-router-dom";

import MechanicOnboardingPage from "@/pages/mechanic/mechanicOnboardingPage";
import useAuthStore from "@/store/authStore";

export const MechanicOnboardingRoute = () => {
    const activeRole = useAuthStore((state) => state.user?.activeRole);

    if (activeRole === "user") {
        return <Navigate to="/user/mechanic-onboarding" replace />;
    }

    return <MechanicOnboardingPage />;
};

