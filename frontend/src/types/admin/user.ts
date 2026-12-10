export type UserRole = "user" | "mechanic" | "admin";

export type PlatformUserRole = UserRole | "superadmin";

export type UserStatus = "active" | "blocked";

export type AuthProvider = "LOCAL" | "GOOGLE";

export interface AdminUser {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber?: string;
    role: UserRole;
    roles?: PlatformUserRole[];
    activeRole?: PlatformUserRole;
    authProvider: AuthProvider;
    status: UserStatus;
}

export interface SuperAdminAccount {
    userId: string;
    fullName: string;
    email: string;
    phoneNumber?: string;
    roles: PlatformUserRole[];
    activeRole: PlatformUserRole;
    authProvider: AuthProvider;
    status: UserStatus;
}

export interface AdminStats {
    totalAdmins: number;
    activeAdmins: number;
    blockedAdmins: number;
}

export interface UserStats {
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
    adminUsers: number;
}