import { Router } from "express";
import { guardDutyWebhookController } from "../../di/container.ts";
import { asyncHandler } from "../../shared/helper/asyncHandler.js";

const webhookRouter = Router();

webhookRouter.post(
    "/guardduty/s3-scan",
    asyncHandler(guardDutyWebhookController.handleS3ScanEvent)
);

export default webhookRouter;

