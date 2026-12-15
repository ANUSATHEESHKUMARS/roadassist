import type { Request, Response } from "express";
import { HttpStatusCode } from "../../application/enum/httpCodes.ts";
import type { ProcessGuardDutyScanResultUseCase } from "../../application/useCase/superadmin/adminApplication/ProcessGuardDutyScanResultUseCase.ts";

export class GuardDutyWebhookController {
    constructor(
        private readonly processGuardDutyScanResultUseCase: ProcessGuardDutyScanResultUseCase
    ) {}

    handleS3ScanEvent = async (req: Request, res: Response): Promise<void> => {
        const result = await this.processGuardDutyScanResultUseCase.execute({
            authorizationHeader: req.headers.authorization,
            webhookSecretHeader: req.headers["x-guardduty-webhook-secret"],
            payload: req.body,
        });

        res.status(HttpStatusCode.OK).json({
            success: true,
            data: result,
        });
    };
}

