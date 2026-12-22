import { UserRole } from "../../../domain/User/entities/User.js"

export type AdminUserStatus = "active" | "blocked"

export interface AdminUserStats {
    totalUsers: number;
    activeUsers: number;
    blockedUsers: number;
}

export interface AdminUser {
    userId : string,
    fullName:string,
    email:string,
    phoneNumber:string,
    roles:UserRole[];
    activeRole:UserRole,
    authProvider:"LOCAL"|"GOOGLE",
    status:AdminUserStatus
}


