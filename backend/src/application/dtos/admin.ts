import type {
    AuthProvider,
    UserRole,
} from "../../domain/User/entities/User.js";

export interface GetUsersResponseDto {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    roles: UserRole[];
    activeRole: UserRole;
    authProvider: AuthProvider;
    status: "active" | "blocked";
}

export interface AdminUserStatsDto {
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
}