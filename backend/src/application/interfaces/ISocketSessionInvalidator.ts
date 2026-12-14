export interface ISocketSessionInvalidator {
    disconnectUser(userId: string): void;
    revokeAdminAccess(userId: string): void;
}

