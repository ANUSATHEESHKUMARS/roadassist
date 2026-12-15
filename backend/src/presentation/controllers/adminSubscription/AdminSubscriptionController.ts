import type { Request, Response } from "express";
import type {
    ICreateAdminSubscriptionOrderUseCase,
    ICreateAdminSubscriptionRenewalOrderUseCase,
    IGetAdminSubscriptionPaymentsUseCase,
    IGetMyAdminSubscriptionUseCase,
    IRecoverAdminSubscriptionPaymentUseCase,
    IVerifyAdminSubscriptionPaymentUseCase,
} from "../../../application/interfaces/adminSubscription/IAdminSubscriptionUseCases.ts";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";

function applyNoStoreHeaders(res: Response): void {
    res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
}

export class AdminSubscriptionController {
    constructor(
        private readonly getMySubscriptionUseCase: IGetMyAdminSubscriptionUseCase,
        private readonly getPaymentsUseCase: IGetAdminSubscriptionPaymentsUseCase,
        private readonly createOrderUseCase: ICreateAdminSubscriptionOrderUseCase,
        private readonly verifyPaymentUseCase: IVerifyAdminSubscriptionPaymentUseCase,
        private readonly createRenewalOrderUseCase?: ICreateAdminSubscriptionRenewalOrderUseCase,
        private readonly recoverPaymentUseCase?: IRecoverAdminSubscriptionPaymentUseCase
    ) {}

    getMySubscription = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.getMySubscriptionUseCase.execute(
            req.user.userId
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin subscription status fetched successfully",
            data,
        });
    };

    getPaymentHistory = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.getPaymentsUseCase.execute(
            req.user.userId,
            req.query?.page,
            req.query?.limit
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin subscription payment history fetched successfully",
            data,
        });
    };

    createPaymentOrder = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.createOrderUseCase.execute(
            req.user.userId,
            req.body
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.CREATED).json({
            success: true,
            message: "Admin subscription Razorpay order created successfully",
            data,
        });
    };

    verifyPayment = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }

        const data = await this.verifyPaymentUseCase.execute(
            req.user.userId,
            req.body
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Admin subscription verified and activated successfully",
            data,
        });
    };

    createRenewalOrder = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }
        if (!this.createRenewalOrderUseCase) {
            throw new Error(
                "AdminSubscription createRenewalOrderUseCase is not configured"
            );
        }

        const data = await this.createRenewalOrderUseCase.execute(
            req.user.userId,
            req.body
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.CREATED).json({
            success: true,
            message:
                "Admin subscription renewal Razorpay order created successfully",
            data,
        });
    };

    checkPaymentStatus = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError(
                "Authentication required",
                "AUTHENTICATION_REQUIRED"
            );
        }
        if (!this.recoverPaymentUseCase) {
            throw new Error(
                "AdminSubscription recoverPaymentUseCase is not configured"
            );
        }

        const data = await this.recoverPaymentUseCase.execute(
            req.user.userId,
            req.body
        );

        applyNoStoreHeaders(res);
        res.status(HttpStatusCode.OK).json({
            success: true,
            message: data.message,
            data,
        });
    };
}

