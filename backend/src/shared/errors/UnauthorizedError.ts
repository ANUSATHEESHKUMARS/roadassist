import { AppError } from "./AppError.ts";

export class UnauthorizedError extends AppError{
    constructor(message : string , code = "UNAUTHORIZED"){
        super(message , 401 ,code)
    }
}