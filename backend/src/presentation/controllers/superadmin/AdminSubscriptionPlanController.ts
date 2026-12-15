import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    ICreateAdminSubscriptionPlanUseCase,
    IGetActiveAdminSubscriptionPlansUseCase,
    IGetAdminSubscriptionPlanByIdUseCase,
    IGetAdminSubscriptionPlansUseCase,
    IUpdateAdminSubscriptionPlanStatusUseCase,
    IUpdateAdminSubscriptionPlanUseCase,
} from "../../../application/interfaces/adminSubscription/IAdminSubscriptionPlanUseCases.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";

function extractSingleRouteParam(value: unknown, fieldLabel: string): string {
    if (typeof value !== "string" || value.trim() === "") {
        throw new BadRequest(`Invalid ${fieldLabel}`, "INVALID_PLAN_ID");
    }

    return value.trim();
}

export class AdminSubscriptionPlanController {
    constructor(
        private readonly createPlanUseCase: ICreateAdminSubscriptionPlanUseCase,
        private readonly updatePlanUseCase: IUpdateAdminSubscriptionPlanUseCase,
        private readonly updatePlanStatusUseCase: IUpdateAdminSubscriptionPlanStatusUseCase,
        private readonly getAllPlansUseCase: IGetAdminSubscriptionPlansUseCase,
        private readonly getPlanByIdUseCase: IGetAdminSubscriptionPlanByIdUseCase,
        private readonly getActivePlansUseCase: IGetActiveAdminSubscriptionPlansUseCase
    ) {}

    createPlan = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const plan = await this.createPlanUseCase.execute(
            req.body,
            req.user.userId
        );

        res.status(HttpStatusCode.CREATED).json({
            success: true,
            message: "Subscription plan created successfully",
            data: plan,
        });
    };

    getAllPlans = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const plans = await this.getAllPlansUseCase.execute();

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Subscription plans fetched successfully",
            data: plans,
        });
    };

    getPlanById = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const planId = extractSingleRouteParam(
            req.params.id,
            "subscription plan ID"
        );
        const plan = await this.getPlanByIdUseCase.execute(planId);

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Subscription plan fetched successfully",
            data: plan,
        });
    };

    updatePlan = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const planId = extractSingleRouteParam(
            req.params.id,
            "subscription plan ID"
        );
        const updatedPlan = await this.updatePlanUseCase.execute(
            planId,
            req.body
        );

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Subscription plan updated successfully",
            data: updatedPlan,
        });
    };

    updatePlanStatus = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const planId = extractSingleRouteParam(
            req.params.id,
            "subscription plan ID"
        );
        const updatedPlan = await this.updatePlanStatusUseCase.execute(
            planId,
            req.body
        );

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: `Subscription plan ${updatedPlan.isActive ? "activated" : "deactivated"} successfully`,
            data: updatedPlan,
        });
    };

    getActivePlans = async (req: Request, res: Response): Promise<void> => {
        if (!req.user?.userId) {
            throw new UnauthorizedError("Authentication required");
        }

        const plans = await this.getActivePlansUseCase.execute();

        res.status(HttpStatusCode.OK).json({
            success: true,
            message: "Active subscription plans fetched successfully",
            data: plans,
        });
    };
}

