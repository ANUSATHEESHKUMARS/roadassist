import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.js";
import type {
    ICreateUserSubscriptionPlanUseCase,
    IGetSuperAdminUserSubscribersUseCase,
    IGetSuperAdminUserSubscriptionPaymentsUseCase,
    IGetUserSubscriptionPlansUseCase,
    IUpdateUserSubscriptionPlanStatusUseCase,
    IUpdateUserSubscriptionPlanUseCase,
} from "../../../application/interfaces/userSubscription/IUserSubscriptionUseCases.js";
import type {
    UserSubscriptionPaymentStatus,
    UserSubscriptionPurchaseType,
} from "../../../domain/userSubscription/UserSubscriptionPayment.js";
import { BadRequest } from "../../../shared/errors/BadRequestError.js";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.js";
import type { CommonResponse } from "../../../shared/types/CommonResponse.js";

export class SuperAdminUserSubscriptionController {
    constructor(
        private readonly createPlanUseCase: ICreateUserSubscriptionPlanUseCase,
        private readonly getPlansUseCase: IGetUserSubscriptionPlansUseCase,
        private readonly updatePlanUseCase: IUpdateUserSubscriptionPlanUseCase,
        private readonly updatePlanStatusUseCase: IUpdateUserSubscriptionPlanStatusUseCase,
        private readonly getSubscribersUseCase: IGetSuperAdminUserSubscribersUseCase,
        private readonly getPaymentsUseCase: IGetSuperAdminUserSubscriptionPaymentsUseCase
    ) {}

    createPlan = async (req: Request, res: Response): Promise<void> => {
        const actorId = req.user?.userId;
        if (!actorId) {
            throw new UnauthorizedError("Authentication required");
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const created = await this.createPlanUseCase.execute(actorId, {
            code: typeof body.code === "string" ? body.code : "",
            name: typeof body.name === "string" ? body.name : "",
            ...(typeof body.description === "string"
                ? { description: body.description }
                : {}),
            pricePaise: Number(body.pricePaise),
            durationDays: Number(body.durationDays),
            ...(typeof body.isActive === "boolean"
                ? { isActive: body.isActive }
                : {}),
        });

        const response: CommonResponse<typeof created> = {
            success: true,
            message: "User subscription plan created successfully",
            data: created,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    getAllPlans = async (_req: Request, res: Response): Promise<void> => {
        const plans = await this.getPlansUseCase.execute();
        const response: CommonResponse<typeof plans> = {
            success: true,
            message: "User subscription plans fetched successfully",
            data: plans,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    updatePlan = async (req: Request, res: Response): Promise<void> => {
        const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
        if (!id) {
            throw new BadRequest("Plan ID is required", "PLAN_ID_REQUIRED");
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const updated = await this.updatePlanUseCase.execute(id, {
            ...(typeof body.name === "string" ? { name: body.name } : {}),
            ...(typeof body.description === "string"
                ? { description: body.description }
                : {}),
            ...(body.clearDescription === true ? { clearDescription: true } : {}),
            ...(body.pricePaise !== undefined
                ? { pricePaise: Number(body.pricePaise) }
                : {}),
            ...(body.durationDays !== undefined
                ? { durationDays: Number(body.durationDays) }
                : {}),
        });

        const response: CommonResponse<typeof updated> = {
            success: true,
            message: "User subscription plan updated successfully",
            data: updated,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    updatePlanStatus = async (req: Request, res: Response): Promise<void> => {
        const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
        if (!id) {
            throw new BadRequest("Plan ID is required", "PLAN_ID_REQUIRED");
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        if (typeof body.isActive !== "boolean") {
            throw new BadRequest(
                "isActive boolean is required",
                "INVALID_PLAN_STATUS"
            );
        }

        const updated = await this.updatePlanStatusUseCase.execute(
            id,
            body.isActive
        );
        const response: CommonResponse<typeof updated> = {
            success: true,
            message: `User subscription plan ${updated.isActive ? "activated" : "deactivated"} successfully`,
            data: updated,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getSubscribers = async (req: Request, res: Response): Promise<void> => {
        const query = req.query as Record<string, unknown>;
        const page = query.page ? Number(query.page) : 1;
        const limit = query.limit ? Number(query.limit) : 10;
        const rawStatus =
            typeof query.status === "string" ? query.status.trim() : "all";
        const status =
            rawStatus === "active" || rawStatus === "expired" ? rawStatus : "all";
        const search =
            typeof query.search === "string" ? query.search.trim() : undefined;

        const data = await this.getSubscribersUseCase.execute({
            page: Number.isFinite(page) ? page : 1,
            limit: Number.isFinite(limit) ? limit : 10,
            status,
            search,
        });

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "User subscribers fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getPayments = async (req: Request, res: Response): Promise<void> => {
        const query = req.query as Record<string, unknown>;
        const page = query.page ? Number(query.page) : 1;
        const limit = query.limit ? Number(query.limit) : 10;
        const status =
            typeof query.status === "string" && query.status.trim()
                ? (query.status.trim() as UserSubscriptionPaymentStatus)
                : undefined;
        const purchaseType =
            typeof query.purchaseType === "string" && query.purchaseType.trim()
                ? (query.purchaseType.trim() as UserSubscriptionPurchaseType)
                : undefined;
        const planId =
            typeof query.planId === "string" && query.planId.trim()
                ? query.planId.trim()
                : undefined;
        const search =
            typeof query.search === "string" ? query.search.trim() : undefined;

        const data = await this.getPaymentsUseCase.execute({
            page: Number.isFinite(page) ? page : 1,
            limit: Number.isFinite(limit) ? limit : 10,
            status,
            purchaseType,
            planId,
            search,
        });

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "User subscription payments fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}

