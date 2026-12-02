import { Request, Response } from "express";
import type { IAdminJobMonitorNotifier } from "../../../application/interfaces/admin/IAdminJobMonitorNotifier.js";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import { IHandlePaymentWebhookUseCase } from "../../../application/interfaces/booking/IScheduledBookingUseCases.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { CommonResponse } from "../../../shared/types/CommonResponse.js";

type RequestWithRawBody = Request & { rawBody?: Buffer };

export class RazorpayWebhookController {
    constructor(
        private readonly handlePaymentWebhookUseCase: IHandlePaymentWebhookUseCase,
        private readonly adminJobMonitorNotifier?: IAdminJobMonitorNotifier
    ) {}

    handle = async (req: Request, res: Response): Promise<void> => {
        const signatureHeader = req.headers["x-razorpay-signature"];
        const signature =
            typeof signatureHeader === "string" ? signatureHeader : "";

        const rawBody = (req as RequestWithRawBody).rawBody;
        if (!rawBody) {
            throw new BadRequest(
                "Raw webhook payload is required for signature verification",
                "MISSING_RAW_BODY"
            );
        }

        const result = await this.handlePaymentWebhookUseCase.execute(
            rawBody,
            signature,
            req.body
        );

        if (result.processed) {
            try {
                const notes = req.body?.payload?.payment?.entity?.notes;
                const bookingId =
                    typeof notes?.bookingId === "string"
                        ? notes.bookingId
                        : undefined;
                const emergencyRequestId =
                    typeof notes?.emergencyRequestId === "string"
                        ? notes.emergencyRequestId
                        : undefined;
                const jobId = bookingId ?? emergencyRequestId;

                if (jobId) {
                    this.adminJobMonitorNotifier?.notifyJobUpdated({
                        jobType: bookingId ? "scheduled" : "emergency",
                        jobId,
                        event: result.event,
                    });
                }
            } catch {
                // Non-blocking admin monitoring notification
            }
        }

        const response: CommonResponse<typeof result> = {
            success: true,
            message: result.message,
            data: result,
        };

        res.status(HttpStatusCode.OK).json(response);
    };
}

