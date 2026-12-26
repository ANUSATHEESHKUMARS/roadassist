import { AppError } from "./AppError.ts";

export class ResourceConflictError extends AppError {
    constructor(message: string, code = "CONFLICT") {
        super(message, 409, code);
        this.name = "ResourceConflictError";
    }
}

