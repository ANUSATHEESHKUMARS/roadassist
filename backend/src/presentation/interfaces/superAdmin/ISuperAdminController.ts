import { Request, Response } from "express";

export interface ISuperAdminController {
    getAdmins(req: Request, res: Response): Promise<void>;
    getAdminStats(req: Request, res: Response): Promise<void>;
    getAdminDetails(req: Request, res: Response): Promise<void>;
    getAdminPayments(req: Request, res: Response): Promise<void>;
    suspendAdmin(req: Request, res: Response): Promise<void>;
    restoreAdmin(req: Request, res: Response): Promise<void>;
    getSubscriptionPayments(req: Request, res: Response): Promise<void>;
    getSubscriptionPaymentDetails(req: Request, res: Response): Promise<void>;
}
