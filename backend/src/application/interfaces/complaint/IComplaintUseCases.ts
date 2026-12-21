import type {
    AdminComplaintDetailDto,
    AdminComplaintListResponseDto,
    CreateComplaintDto,
    CustomerComplaintDetailDto,
    CustomerComplaintSummaryDto,
    MechanicComplaintDetailDto,
    MechanicComplaintSummaryDto,
    MechanicDisciplinaryStatusDto,
    RequestMechanicResponseDto,
    ResolveComplaintDto,
    ResolveComplaintResponseDto,
    SubmitMechanicResponseDto,
    UploadedComplaintEvidenceItemDto,
} from "../../dtos/complaint/ComplaintDtos.js";
import type {
    ComplaintCategory,
    ComplaintServiceType,
    ComplaintStatus,
} from "../../../domain/complaint/ComplaintTypes.js";
import type { ComplaintListPagination } from "../../../domain/repositories/IComplaintRepository.js";

export interface IUploadComplaintEvidenceUseCase {
    execute(
        actorId: string,
        actorRole: "customer" | "mechanic",
        files: Express.Multer.File[]
    ): Promise<UploadedComplaintEvidenceItemDto[]>;
}

export interface ICreateComplaintUseCase {
    execute(
        customerId: string,
        dto: CreateComplaintDto
    ): Promise<CustomerComplaintDetailDto>;
}

export interface IGetCustomerComplaintsUseCase {
    execute(
        customerId: string,
        query: {
            status?: ComplaintStatus;
            serviceType?: ComplaintServiceType;
            page?: number;
            limit?: number;
        }
    ): Promise<{
        items: CustomerComplaintSummaryDto[];
        pagination: ComplaintListPagination;
    }>;
}

export interface IGetCustomerComplaintDetailsUseCase {
    execute(
        customerId: string,
        complaintId: string
    ): Promise<CustomerComplaintDetailDto>;
}

export interface IGetAdminComplaintsUseCase {
    execute(query: {
        status?: ComplaintStatus;
        category?: ComplaintCategory;
        serviceType?: ComplaintServiceType;
        assignedAdminId?: string;
        unassignedOnly?: boolean;
        mechanicId?: string;
        search?: string;
        fromDate?: string;
        toDate?: string;
        page?: number;
        limit?: number;
    }): Promise<AdminComplaintListResponseDto>;
}

export interface IGetAdminComplaintDetailsUseCase {
    execute(complaintId: string): Promise<AdminComplaintDetailDto>;
}

export interface IClaimComplaintInvestigationUseCase {
    execute(
        complaintId: string,
        adminId: string
    ): Promise<AdminComplaintDetailDto>;
}

export interface IRequestMechanicResponseUseCase {
    execute(
        complaintId: string,
        adminId: string,
        dto: RequestMechanicResponseDto
    ): Promise<AdminComplaintDetailDto>;
}

export interface IResolveComplaintUseCase {
    execute(
        complaintId: string,
        adminId: string,
        dto: ResolveComplaintDto
    ): Promise<ResolveComplaintResponseDto>;
}

export interface IGetMechanicComplaintsUseCase {
    execute(
        mechanicId: string,
        query: {
            status?: ComplaintStatus;
            page?: number;
            limit?: number;
        }
    ): Promise<{
        items: MechanicComplaintSummaryDto[];
        pagination: ComplaintListPagination;
    }>;
}

export interface IGetMechanicComplaintDetailsUseCase {
    execute(
        mechanicId: string,
        complaintId: string
    ): Promise<MechanicComplaintDetailDto>;
}

export interface ISubmitMechanicResponseUseCase {
    execute(
        mechanicId: string,
        complaintId: string,
        dto: SubmitMechanicResponseDto
    ): Promise<MechanicComplaintDetailDto>;
}

export interface IGetMechanicDisciplinaryStatusUseCase {
    execute(mechanicId: string): Promise<MechanicDisciplinaryStatusDto>;
}

