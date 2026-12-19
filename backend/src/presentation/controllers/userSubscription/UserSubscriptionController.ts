import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    ICreateUserSubscriptionOrderUseCase,
    IGetActiveUserSubscriptionPlansUseCase,
    IGetMyUserSubscriptionUseCase,
    IGetUserSubscriptionHistoryUseCase,
    IRecoverUserSubscriptionPaymentUseCase,
    IVerifyUserSubscriptionPaymentUseCase,
} from "../../../application/interfaces/userSubscription/IUserSubscriptionUseCases.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

function setNoStoreHeaders(res: Response): void {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
}

export class UserSubscriptionController {
    constructor(
        private readonly getActivePlansUseCase: IGetActiveUserSubscriptionPlansUseCase,
        private readonly getMySubscriptionUseCase: IGetMyUserSubscriptionUseCase,
        private readonly getHistoryUseCase: IGetUserSubscriptionHistoryUseCase,
        private readonly createOrderUseCase: ICreateUserSubscriptionOrderUseCase,
        private readonly verifyPaymentUseCase: IVerifyUserSubscriptionPaymentUseCase,
        private readonly recoverPaymentUseCase: IRecoverUserSubscriptionPaymentUseCase
    ) {}

    getActivePlans = async (_req: Request, res: Response): Promise<void> => {
        const plans = await this.getActivePlansUseCase.execute();
        const response: CommonResponse<typeof plans> = {
            success: true,
            message: "Active User Subscription plans fetched successfully",
            data: plans,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getMySubscription = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Authentication required");
        }

        setNoStoreHeaders(res);
        const status = await this.getMySubscriptionUseCase.execute(userId);
        const response: CommonResponse<typeof status> = {
            success: true,
            message: "User subscription status fetched successfully",
            data: status,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getPaymentHistory = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const page = req.query.page ? Number(req.query.page) : 1;
        const limit = req.query.limit ? Number(req.query.limit) : 10;

        setNoStoreHeaders(res);
        const history = await this.getHistoryUseCase.execute(
            userId,
            Number.isFinite(page) ? page : 1,
            Number.isFinite(limit) ? limit : 10
        );
        const response: CommonResponse<typeof history> = {
            success: true,
            message: "User subscription payment history fetched successfully",
            data: history,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    createPaymentOrder = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const planId = typeof body.planId === "string" ? body.planId.trim() : "";
        if (!planId) {
            throw new BadRequest("planId is required", "PLAN_ID_REQUIRED");
        }

        setNoStoreHeaders(res);
        const order = await this.createOrderUseCase.execute(userId, planId);
        const response: CommonResponse<typeof order> = {
            success: true,
            message: "Subscription payment order created successfully",
            data: order,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    verifyPayment = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const razorpayOrderId =
            typeof body.razorpayOrderId === "string"
                ? body.razorpayOrderId.trim()
                : "";
        const razorpayPaymentId =
            typeof body.razorpayPaymentId === "string"
                ? body.razorpayPaymentId.trim()
                : "";
        const razorpaySignature =
            typeof body.razorpaySignature === "string"
                ? body.razorpaySignature.trim()
                : "";

        setNoStoreHeaders(res);
        const result = await this.verifyPaymentUseCase.execute(userId, {
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
        });
        const response: CommonResponse<typeof result> = {
            success: true,
            message: result.alreadyProcessed
                ? "Subscription payment already verified"
                : "RoadAssist Premium activated successfully",
            data: result,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    checkPaymentStatus = async (req: Request, res: Response): Promise<void> => {
        const userId = req.user?.userId;
        if (!userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const paymentId =
            typeof body.paymentId === "string" ? body.paymentId.trim() : undefined;
        const razorpayOrderId =
            typeof body.razorpayOrderId === "string"
                ? body.razorpayOrderId.trim()
                : undefined;

        setNoStoreHeaders(res);
        const result = await this.recoverPaymentUseCase.execute(userId, {
            paymentId,
            razorpayOrderId,
        });
        const response: CommonResponse<typeof result> = {
            success: true,
            message: result.activated
                ? "Subscription payment verified and active"
                : "Subscription payment status checked",
            data: result,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

