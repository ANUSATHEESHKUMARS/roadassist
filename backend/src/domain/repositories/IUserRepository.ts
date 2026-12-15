import { ITransactionContext } from "../../infrastructure/databases/interface/ITransactionContext.js"
import { AccountStatus, User, UserRole } from "../User/entities/User.js"
export interface SuspendAdminAccessParams {
    userId: string;
    reason: string;
    actorId: string;
    now: Date;
    fallbackActiveRole?: UserRole;
}

export interface RestoreAdminAccessParams {
    userId: string;
    reason: string;
    actorId: string;
    now: Date;
}

export interface IUserRepository {
    save(user: User): Promise<User>
    findbyemail(email: string): Promise<User | null>
    findAll(): Promise<User[]>
    createGoogleUser(data: {
        fullName: string,
        email: string,
        googleId: string,
    }): Promise<User>
    findById(userId: string): Promise<User | null>;
    updateStatus(userId: string,
        status: AccountStatus
    ): Promise<User | null>
    updatePassword(userId: string, passwordHash: string): Promise<User | null>;

    addRole(userId: string,
        roles: UserRole,
       
        transaction? : ITransactionContext
    ): Promise<User | null>;

    updateActiveRole(userId:string,
        roles:UserRole
    ):Promise<User|null>

    findByIds(userIds: string[]): Promise<User[]>;

    findIdsByNameSearch(searchTerm: string): Promise<string[]>;

    suspendAdminAccess?(params: SuspendAdminAccessParams): Promise<User | null>;

    restoreAdminAccess?(params: RestoreAdminAccessParams): Promise<User | null>;
}

