import { AppError } from "./AppError.ts";

export class ConflictError extends AppError{
    constructor(message : string , code = "CONFLICT"){
        super(message, 404, code)
    }
}