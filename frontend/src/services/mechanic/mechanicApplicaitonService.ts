
import apiClient from "../apiClient";
import API_ROUTES from "../apiRoutes";
import type {
  SaveMechanicDraftRequest,
  OnboardingApiResponse,
} from "@/types/mechanic/mechanicOnboarding";

import type { MechanicDocumentType } from '../../types/mechanic/common'

function trimNonEmptyString(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function sanitizeMechanicDraftPayload(
  payload: SaveMechanicDraftRequest
): SaveMechanicDraftRequest {
  const sanitized: SaveMechanicDraftRequest = {
    ...(payload.experienceYears !== undefined
      ? { experienceYears: payload.experienceYears }
      : {}),
    ...(payload.specializations !== undefined
      ? { specializations: payload.specializations }
      : {}),
    ...(payload.supportedVehicleTypes !== undefined
      ? { supportedVehicleTypes: payload.supportedVehicleTypes }
      : {}),
    ...(payload.serviceOffered !== undefined
      ? { serviceOffered: payload.serviceOffered }
      : {}),
    ...(payload.serviceModel !== undefined
      ? { serviceModel: payload.serviceModel }
      : {}),
    ...(payload.latitude !== undefined ? { latitude: payload.latitude } : {}),
    ...(payload.longitude !== undefined
      ? { longitude: payload.longitude }
      : {}),
    ...(payload.locationSource !== undefined
      ? { locationSource: payload.locationSource }
      : {}),
    ...(payload.serviceRadiusKm !== undefined
      ? { serviceRadiusKm: payload.serviceRadiusKm }
      : {}),
    ...(payload.workshopLatitude !== undefined
      ? { workshopLatitude: payload.workshopLatitude }
      : {}),
    ...(payload.workshopLongitude !== undefined
      ? { workshopLongitude: payload.workshopLongitude }
      : {}),
    ...(payload.workshopLocationSource !== undefined
      ? { workshopLocationSource: payload.workshopLocationSource }
      : {}),
    ...(payload.documents !== undefined ? { documents: payload.documents } : {}),
  };

  const profilePhotoKey = trimNonEmptyString(payload.profilePhotoKey);
  if (profilePhotoKey !== undefined) sanitized.profilePhotoKey = profilePhotoKey;

  const professionalDescription = trimNonEmptyString(
    payload.professionalDescription
  );
  if (professionalDescription !== undefined) {
    sanitized.professionalDescription = professionalDescription;
  }

  const serviceAddress = trimNonEmptyString(payload.serviceAddress);
  if (serviceAddress !== undefined) sanitized.serviceAddress = serviceAddress;

  const pincode = trimNonEmptyString(payload.pincode);
  if (pincode !== undefined) sanitized.pincode = pincode;

  const workshopName = trimNonEmptyString(payload.workshopName);
  if (workshopName !== undefined) sanitized.workshopName = workshopName;

  const workshopAddress = trimNonEmptyString(payload.workshopAddress);
  if (workshopAddress !== undefined) {
    sanitized.workshopAddress = workshopAddress;
  }

  return sanitized;
}

export const saveMechanicDraft = async (
  payload: SaveMechanicDraftRequest
): Promise<OnboardingApiResponse> => {
  const sanitizedPayload = sanitizeMechanicDraftPayload(payload);
  const response = await apiClient.patch<OnboardingApiResponse>(
    API_ROUTES.MECHANIC.DRAFT,
    sanitizedPayload
  );

  return response.data;
};



export const submitMechanicApplication = async (): Promise<OnboardingApiResponse> => {
  const response = await apiClient.post<OnboardingApiResponse>(
    API_ROUTES.MECHANIC.SUBMIT,
  );
  return response.data;
};



export interface UploadedDocument {
  fileKey: string;
  fileUrl?: string;
}

interface MediaUploadResponse {
  success: boolean;
  message?: string;
  data?: {
    fileKey?: string;
    url?: string;
    fileUrl?: string;
  };
}



const uploadMechanicMedia = async (
  file: File,
  section: "mechanic_verification" | "mechanic_profile",
  documentType?: MechanicDocumentType
): Promise<UploadedDocument> => {
  const formData = new FormData();

  formData.append("file", file);
  formData.append("section", section);

  if (documentType) {
    formData.append("documentType", documentType);
  }

  const response = await apiClient.post<MediaUploadResponse>(
    API_ROUTES.MECHANIC.UPLOAD_MEDIA,
    formData
  );

  const result = response.data;
  const uploadedFile = result.data;

  if (!result.success || !uploadedFile?.fileKey) {
    throw new Error(
      result.message || "Failed to upload media."
    );
  }

  return {
    fileKey: uploadedFile.fileKey,
    fileUrl: uploadedFile.url ?? uploadedFile.fileUrl,
  };
};



export const uploadOnboardingDocument = async (
  file: File,
  documentType: MechanicDocumentType
): Promise<UploadedDocument> => {
  return uploadMechanicMedia(
    file,
    "mechanic_verification",
    documentType
  );
};



export const uploadMechanicProfilePhoto = async (
  file: File
): Promise<UploadedDocument> => {
  return uploadMechanicMedia(
    file,
    "mechanic_profile"
  );
};


export interface MyMechanicApplicationResponse {
  success: boolean;
  message: string;
  data: {
    id: string;
    userId: string;
    status: string;
    profilePhotoKey?: string;
    profilePhotoUrl?: string;
    experienceYears?: number;
    specializations?: {
      categoryId: string;
      categoryName?: string;
      subcategories: {
        subcategoryId: string;
        subcategoryName?: string;
        verificationStatus: "pending" | "approved" | "rejected";
        reviewedBy?: string;
        reviewedAt?: string;
        rejectionReason?: string;
      }[];
    }[];
    supportedVehicleTypes?: string[];
    serviceOffered?: string[];
    serviceModel?: string;
    serviceAddress?: string;
    pincode?: string;
    latitude?: number;
    longitude?: number;
    locationSource?: "gps" | "map" | "manual";
    serviceRadiusKm?: number;
    workshopName?: string;
    workshopAddress?: string;
    workshopLatitude?: number;
    workshopLongitude?: number;
    workshopLocationSource?: "gps" | "map" | "manual";
    professionalDescription?: string;
    documents?: {
      documentType: string;
      fileKey?: string;
      originalName: string;
      mimeType?: string;
      verificationStatus: "pending" | "verified" | "rejected";
      rejectionReason?: string;
      reviewedBy?: string;
      reviewedAt?: string;
      uploadedAt?: string;
    }[];
    submittedAt?: string;
    reviewedAt?: string;
    reviewReason?: string;
  } | null;
}

export interface MechanicDocumentViewData {
  applicationId: string;
  documentType: string;
  originalName: string;
  mimeType: string;
  verificationStatus: "pending" | "verified" | "rejected";
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  uploadedAt?: string;
  previewSupported: boolean;
  url: string;
  expiresInSeconds: number;
}

export interface MechanicDocumentViewResponse {
  success: boolean;
  message: string;
  data: MechanicDocumentViewData;
}

export const getMyMechanicApplication = async (): Promise<MyMechanicApplicationResponse> => {
  const response = await apiClient.get<MyMechanicApplicationResponse>(
    API_ROUTES.MECHANIC.MY_APPLICATION
  );

  return response.data;
};

export const getMyMechanicApplicationDocumentUrl = async (
  documentType: string
): Promise<MechanicDocumentViewResponse> => {
  const response = await apiClient.get<MechanicDocumentViewResponse>(
    API_ROUTES.MECHANIC.MY_APPLICATION_DOCUMENT_VIEW(documentType)
  );

  return response.data;
};


