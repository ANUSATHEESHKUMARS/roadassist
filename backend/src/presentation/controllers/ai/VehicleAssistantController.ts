import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type { IAnalyzeVehicleProblemUseCase } from "../../../application/interfaces/ai/IVehicleAssistantUseCases.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";

function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

export class VehicleAssistantController {
    constructor(
        private readonly analyzeVehicleProblemUseCase: IAnalyzeVehicleProblemUseCase
    ) {}

    analyzeProblem = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.analyzeVehicleProblemUseCase.execute(
            userId,
            req.body
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Vehicle guidance generated successfully",
            data,
        });
    };
}

