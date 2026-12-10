import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    IGetMyMechanicBankDetailsUseCase,
    IUpsertMechanicBankDetailsUseCase,
} from "../../../application/interfaces/mechanic/IMechanicBankUseCases.js";
import type {
    SafeMechanicBankAccountDto,
    UpsertMechanicBankDetailsDto,
} from "../../../application/dtos/mechanic/MechanicBankDtos.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

export class MechanicBankController {
    constructor(
        private readonly getMyBankDetailsUseCase: IGetMyMechanicBankDetailsUseCase,
        private readonly upsertBankDetailsUseCase: IUpsertMechanicBankDetailsUseCase
    ) {}

    getMyBankDetails = async (req: Request, res: Response): Promise<void> => {
        const mechanicId = req.user?.userId;
        if (!mechanicId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const bankDetails = await this.getMyBankDetailsUseCase.execute(mechanicId);
        const response: CommonResponse<SafeMechanicBankAccountDto | null> = {
            success: true,
            message: bankDetails
                ? "Mechanic bank details retrieved successfully"
                : "No mechanic bank details submitted yet",
            data: bankDetails,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    upsertMyBankDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = req.user?.userId;
        if (!mechanicId) {
            throw new UnauthorizedError("Unauthorized, please log in.");
        }

        const payload = (req.body ?? {}) as Partial<UpsertMechanicBankDetailsDto>;
        const bankDetails = await this.upsertBankDetailsUseCase.execute(
            mechanicId,
            payload
        );

        const response: CommonResponse<SafeMechanicBankAccountDto> = {
            success: true,
            message:
                "Bank details submitted successfully and are pending admin verification",
            data: bankDetails,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

