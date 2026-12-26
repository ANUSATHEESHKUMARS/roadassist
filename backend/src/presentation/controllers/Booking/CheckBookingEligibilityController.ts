import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type { ICheckScheduledBookingEligibilityUseCase } from "../../../application/interfaces/userSubscription/IUserSubscriptionUseCases.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";
import type { CommonResponse } from "../../../shared/types/CommonResponse.ts";

export class CheckBookingEligibilityController {
    constructor(
        private readonly checkEligibilityUseCase: ICheckScheduledBookingEligibilityUseCase
    ) {}

    getEligibility = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const eligibility = await this.checkEligibilityUseCase.execute(userId);

        res.setHeader(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.setHeader("Pragma", "no-cache");

        const response: CommonResponse<typeof eligibility> = {
            success: true,
            message: "Scheduled booking eligibility evaluated successfully",
            data: eligibility,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

