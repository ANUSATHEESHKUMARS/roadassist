import type {
    MediaPage,
    MediaResponse,
    PublicMediaListResponse,
    ReplaceMediaPayload,
    SingleMediaResponse,
    UpdateMediaMetadataPayload,
    UploadPublicMediaPayload,
} from "@/types/media";
import apiClient from "./apiClient";
import API_ROUTES from "./apiRoutes";

export const uploadMedia = async (
    payload: UploadPublicMediaPayload
): Promise<SingleMediaResponse> => {
    const formData = new FormData();
    formData.append("file", payload.file);
    formData.append("page", payload.page);
    formData.append("section", payload.section);
    formData.append("slotKey", payload.slotKey);

    if (payload.altText !== undefined) {
        formData.append("altText", payload.altText);
    }

    const response = await apiClient.post<SingleMediaResponse>(
        API_ROUTES.ADMIN.UPLOAD_MEDIA,
        formData,
        {
            onUploadProgress: (event) => {
                if (!payload.onUploadProgress || !event.total) {
                    return;
                }
                const percent = Math.min(
                    100,
                    Math.round((event.loaded * 100) / event.total)
                );
                payload.onUploadProgress(percent);
            },
        }
    );

    return response.data;
};

export const getMedia = async (params?: {
    page?: MediaPage;
    section?: string;
    status?: "active" | "inactive" | "legacy";
}): Promise<MediaResponse> => {
    const response = await apiClient.get<MediaResponse>(API_ROUTES.ADMIN.MEDIA, {
        params,
    });
    return response.data;
};

export const updateMedia = async (
    id: string,
    payload: UpdateMediaMetadataPayload
): Promise<SingleMediaResponse> => {
    const response = await apiClient.patch<SingleMediaResponse>(
        API_ROUTES.ADMIN.MEDIA_BY_ID(id),
        payload
    );
    return response.data;
};

export const replaceMedia = async (
    id: string,
    payload: ReplaceMediaPayload
): Promise<SingleMediaResponse> => {
    const formData = new FormData();
    formData.append("file", payload.file);

    if (payload.altText !== undefined) {
        formData.append("altText", payload.altText);
    }
    if (payload.slotKey !== undefined) {
        formData.append("slotKey", payload.slotKey);
    }

    const response = await apiClient.put<SingleMediaResponse>(
        API_ROUTES.ADMIN.MEDIA_REPLACE(id),
        formData,
        {
            onUploadProgress: (event) => {
                if (!payload.onUploadProgress || !event.total) {
                    return;
                }
                const percent = Math.min(
                    100,
                    Math.round((event.loaded * 100) / event.total)
                );
                payload.onUploadProgress(percent);
            },
        }
    );

    return response.data;
};

export const deleteMedia = async (
    id: string
): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete<{ success: boolean; message: string }>(
        API_ROUTES.ADMIN.MEDIA_BY_ID(id)
    );
    return response.data;
};

export const getPublicMedia = async (
    params?: {
        page?: MediaPage;
        section?: string;
    },
    config?: {
        signal?: AbortSignal;
    }
): Promise<PublicMediaListResponse> => {
    const response = await apiClient.get<PublicMediaListResponse>(
        API_ROUTES.MEDIA.PUBLIC,
        {
            params,
            signal: config?.signal,
        }
    );
    return response.data;
};
