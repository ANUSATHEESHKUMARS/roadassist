import { Navigate, Outlet } from "react-router-dom";

import { useAuthStore } from "@/store/authStore";
import { getDefaultPathForRole } from "./PublicRoutes";

const PublicRoute = () => {
    const user = useAuthStore((state) => state.user);

    if (user) {
        return (
            <Navigate
                to={getDefaultPathForRole(user.activeRole)}
                replace
            />
        );
    }

    return <Outlet />;
};

export default PublicRoute;

