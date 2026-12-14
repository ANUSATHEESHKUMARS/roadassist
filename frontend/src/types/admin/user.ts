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
    isGrandfatheredAdmin?: boolean;
    adminGrandfatheredAt?: string;
    adminSuspended?: boolean;
    adminSuspensionReason?: string;
    adminSuspendedAt?: string;
    adminSuspendedBy?: string;
    adminRestorationReason?: string;
    adminRestoredAt?: string;
    adminRestoredBy?: string;
    subscriptionType?: "grandfathered" | "paid" | "missing";
    subscriptionEffectiveStatus?:
        | "grandfathered"
        | "active"
        | "expired"
        | "missing";
    subscription?: {
        id: string;
        planId: string;
        planCode: string;
        planName: string;
        pricePaise: number;
        durationDays: number;
        currency: "INR";
        status: "active" | "expired";
        startsAt: string;
        expiresAt: string;
        remainingDays: number;
        manualRenewalOnly: true;
    } | null;
    effectiveEntitlement?: {
        entitled: boolean;
        reasonCode?: string;
        reason?: string;
    };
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