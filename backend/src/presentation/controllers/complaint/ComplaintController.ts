import type { Request, Response } from "express";
import { HttpStatusCode } from "../../../application/enum/httpCodes.ts";
import type {
    IClaimComplaintInvestigationUseCase,
    ICreateComplaintUseCase,
    IGetAdminComplaintDetailsUseCase,
    IGetAdminComplaintsUseCase,
    IGetCustomerComplaintDetailsUseCase,
    IGetCustomerComplaintsUseCase,
    IGetMechanicComplaintDetailsUseCase,
    IGetMechanicComplaintsUseCase,
    IGetMechanicDisciplinaryStatusUseCase,
    IRequestMechanicResponseUseCase,
    IResolveComplaintUseCase,
    ISubmitMechanicResponseUseCase,
    IUploadComplaintEvidenceUseCase,
} from "../../../application/interfaces/complaint/IComplaintUseCases.ts";
import type {
    ComplaintCategory,
    ComplaintServiceType,
    ComplaintStatus,
} from "../../../domain/complaint/ComplaintTypes.ts";
import { UnauthorizedError } from "../../../shared/errors/UnauthorizedError.ts";
import type { CommonResponse } from "../../../shared/types/CommonResponse.ts";

function requireUserId(req: Request): string {
    const userId = req.user?.userId;
    if (!userId) {
        throw new UnauthorizedError("Authentication required");
    }
    return userId;
}

function getParam(req: Request, key: string): string {
    const val = req.params[key];
    return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

function getOptionalStringQuery(
    value: unknown
): string | undefined {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
}

export class ComplaintController {
    constructor(
        private readonly uploadEvidenceUseCase: IUploadComplaintEvidenceUseCase,
        private readonly createComplaintUseCase: ICreateComplaintUseCase,
        private readonly getCustomerComplaintsUseCase: IGetCustomerComplaintsUseCase,
        private readonly getCustomerComplaintDetailsUseCase: IGetCustomerComplaintDetailsUseCase,
        private readonly getMechanicComplaintsUseCase: IGetMechanicComplaintsUseCase,
        private readonly getMechanicComplaintDetailsUseCase: IGetMechanicComplaintDetailsUseCase,
        private readonly submitMechanicResponseUseCase: ISubmitMechanicResponseUseCase,
        private readonly getMechanicDisciplinaryStatusUseCase: IGetMechanicDisciplinaryStatusUseCase,
        private readonly getAdminComplaintsUseCase: IGetAdminComplaintsUseCase,
        private readonly getAdminComplaintDetailsUseCase: IGetAdminComplaintDetailsUseCase,
        private readonly claimComplaintInvestigationUseCase: IClaimComplaintInvestigationUseCase,
        private readonly requestMechanicResponseUseCase: IRequestMechanicResponseUseCase,
        private readonly resolveComplaintUseCase: IResolveComplaintUseCase
    ) {}

    uploadCustomerEvidence = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const userId = requireUserId(req);
        const files = Array.isArray(req.files) ? req.files : [];
        const data = await this.uploadEvidenceUseCase.execute(
            userId,
            "customer",
            files
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Complaint evidence uploaded successfully",
            data,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    uploadMechanicEvidence = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = requireUserId(req);
        const files = Array.isArray(req.files) ? req.files : [];
        const data = await this.uploadEvidenceUseCase.execute(
            mechanicId,
            "mechanic",
            files
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Response evidence uploaded successfully",
            data,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    createComplaint = async (req: Request, res: Response): Promise<void> => {
        const customerId = requireUserId(req);
        const data = await this.createComplaintUseCase.execute(
            customerId,
            req.body ?? {}
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Complaint submitted successfully",
            data,
        };
        res.status(HttpStatusCode.CREATED).json(response);
    };

    getMyComplaints = async (req: Request, res: Response): Promise<void> => {
        const customerId = requireUserId(req);
        const status = getOptionalStringQuery(req.query.status) as
            | ComplaintStatus
            | undefined;
        const serviceType = getOptionalStringQuery(req.query.serviceType) as
            | ComplaintServiceType
            | undefined;

        const data = await this.getCustomerComplaintsUseCase.execute(
            customerId,
            {
                ...(status !== undefined ? { status } : {}),
                ...(serviceType !== undefined ? { serviceType } : {}),
                ...(req.query.page !== undefined
                    ? { page: Number(req.query.page) }
                    : {}),
                ...(req.query.limit !== undefined
                    ? { limit: Number(req.query.limit) }
                    : {}),
            }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Customer complaints fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getMyComplaintDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const customerId = requireUserId(req);
        const complaintId = getParam(req, "id");
        const data = await this.getCustomerComplaintDetailsUseCase.execute(
            customerId,
            complaintId
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Complaint details fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getMechanicComplaints = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = requireUserId(req);
        const status = getOptionalStringQuery(req.query.status) as
            | ComplaintStatus
            | undefined;

        const data = await this.getMechanicComplaintsUseCase.execute(
            mechanicId,
            {
                ...(status !== undefined ? { status } : {}),
                ...(req.query.page !== undefined
                    ? { page: Number(req.query.page) }
                    : {}),
                ...(req.query.limit !== undefined
                    ? { limit: Number(req.query.limit) }
                    : {}),
            }
        );

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic complaints fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getMechanicComplaintDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = requireUserId(req);
        const complaintId = getParam(req, "id");
        const data = await this.getMechanicComplaintDetailsUseCase.execute(
            mechanicId,
            complaintId
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic complaint details fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    submitMechanicResponse = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = requireUserId(req);
        const complaintId = getParam(req, "id");
        const data = await this.submitMechanicResponseUseCase.execute(
            mechanicId,
            complaintId,
            req.body ?? {}
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic response submitted successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getMechanicDisciplinaryStatus = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const mechanicId = requireUserId(req);
        const data =
            await this.getMechanicDisciplinaryStatusUseCase.execute(mechanicId);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic disciplinary status fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getAdminComplaints = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        requireUserId(req);
        const status = getOptionalStringQuery(req.query.status) as
            | ComplaintStatus
            | undefined;
        const category = getOptionalStringQuery(req.query.category) as
            | ComplaintCategory
            | undefined;
        const serviceType = getOptionalStringQuery(req.query.serviceType) as
            | ComplaintServiceType
            | undefined;
        const assignedAdminId = getOptionalStringQuery(
            req.query.assignedAdminId
        );
        const mechanicId = getOptionalStringQuery(req.query.mechanicId);
        const search = getOptionalStringQuery(req.query.search);
        const fromDate = getOptionalStringQuery(req.query.fromDate);
        const toDate = getOptionalStringQuery(req.query.toDate);
        const unassignedOnly = req.query.unassignedOnly === "true";

        const data = await this.getAdminComplaintsUseCase.execute({
            ...(status !== undefined ? { status } : {}),
            ...(category !== undefined ? { category } : {}),
            ...(serviceType !== undefined ? { serviceType } : {}),
            ...(assignedAdminId !== undefined ? { assignedAdminId } : {}),
            ...(unassignedOnly ? { unassignedOnly } : {}),
            ...(mechanicId !== undefined ? { mechanicId } : {}),
            ...(search !== undefined ? { search } : {}),
            ...(fromDate !== undefined ? { fromDate } : {}),
            ...(toDate !== undefined ? { toDate } : {}),
            ...(req.query.page !== undefined
                ? { page: Number(req.query.page) }
                : {}),
            ...(req.query.limit !== undefined
                ? { limit: Number(req.query.limit) }
                : {}),
        });

        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Admin complaints fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    getAdminComplaintDetails = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        requireUserId(req);
        const complaintId = getParam(req, "id");
        const data =
            await this.getAdminComplaintDetailsUseCase.execute(complaintId);
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Admin complaint details fetched successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    claimComplaintInvestigation = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = requireUserId(req);
        const complaintId = getParam(req, "id");
        const data = await this.claimComplaintInvestigationUseCase.execute(
            complaintId,
            adminId
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Complaint investigation claimed successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    requestMechanicResponse = async (
        req: Request,
        res: Response
    ): Promise<void> => {
        const adminId = requireUserId(req);
        const complaintId = getParam(req, "id");
        const data = await this.requestMechanicResponseUseCase.execute(
            complaintId,
            adminId,
            req.body ?? {}
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Mechanic response requested successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };

    resolveComplaint = async (req: Request, res: Response): Promise<void> => {
        const adminId = requireUserId(req);
        const complaintId = getParam(req, "id");
        const data = await this.resolveComplaintUseCase.execute(
            complaintId,
            adminId,
            req.body ?? {}
        );
        const response: CommonResponse<typeof data> = {
            success: true,
            message: "Complaint resolved successfully",
            data,
        };
        res.status(HttpStatusCode.OK).json(response);
    };
}
