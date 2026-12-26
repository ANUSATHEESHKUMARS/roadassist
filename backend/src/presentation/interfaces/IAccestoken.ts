import { UserRole } from "../../domain/User/entities/User.ts";

export interface IAccesstoken {
    userId : string;
    email : string,
    roles :UserRole[]
}