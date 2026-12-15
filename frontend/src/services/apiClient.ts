import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "@/store/authStore";
import API_ROUTES from "./apiRoutes";
import {
    CSRF_HEADER_NAME,
    clearCsrfToken,
    ensureCsrfToken,
    getAuthSessionEpoch,
    getCsrfEpoch,
    isCsrfEndpointUrl,
    isTrustedApiUrl,
    isUnsafeHttpMethod,
    refreshCsrfToken,
    registerCsrfRequestExecutor,
} from "./csrfService";

type RetriableRequestConfig = InternalAxiosRequestConfig & {
    _retry?: boolean;
    _csrfRetry?: boolean;
    _csrfEpoch?: number;
    _authEpoch?: number;
    _snapshotUserId?: string | null;
    _snapshotActiveRole?: string | null;
};

function getCurrentUserSnapshot(): { userId: string | null; activeRole: string | null } {
    const user = useAuthStore.getState().user;
    return {
        userId: user?.userId ?? null,
        activeRole: user?.activeRole ?? null,
    };
}

function hasMatchingSessionSnapshot(config: RetriableRequestConfig): boolean {
    if (config._authEpoch !== getAuthSessionEpoch()) {
        return false;
    }
    const current = getCurrentUserSnapshot();
    return (
        current.userId === (config._snapshotUserId ?? null) &&
        current.activeRole === (config._snapshotActiveRole ?? null)
    );
}

const apiClient = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
    withCredentials: true,
});

registerCsrfRequestExecutor((url) => apiClient.get(url));

let inFlightRefreshPromise: Promise<void> | null = null;
let inFlightRefreshAuthEpoch = 0;

function removeCsrfHeader(config: InternalAxiosRequestConfig): void {
    if (!config.headers) {
        return;
    }
    if (config.headers instanceof AxiosHeaders) {
        config.headers.delete(CSRF_HEADER_NAME);
        return;
    }
    const headersRecord = config.headers as Record<string, unknown>;
    delete headersRecord[CSRF_HEADER_NAME];
    delete headersRecord[CSRF_HEADER_NAME.toLowerCase()];
}

function setCsrfHeader(config: InternalAxiosRequestConfig, token: string): void {
    if (!config.headers) {
        config.headers = new AxiosHeaders({ [CSRF_HEADER_NAME]: token });
        return;
    }
    if (config.headers instanceof AxiosHeaders) {
        config.headers.set(CSRF_HEADER_NAME, token);
        return;
    }
    (config.headers as Record<string, string>)[CSRF_HEADER_NAME] = token;
}

function redirectToLogin(path: string): void {
    if (typeof window !== "undefined" && window.location) {
        window.location.href = path;
    }
}

apiClient.interceptors.request.use(async (config) => {
    const retriableConfig = config as RetriableRequestConfig;
    const isReplay = Boolean(retriableConfig._retry || retriableConfig._csrfRetry);

    if (!isReplay) {
        const snapshot = getCurrentUserSnapshot();
        retriableConfig._authEpoch = getAuthSessionEpoch();
        retriableConfig._snapshotUserId = snapshot.userId;
        retriableConfig._snapshotActiveRole = snapshot.activeRole;
    } else if (!hasMatchingSessionSnapshot(retriableConfig)) {
        throw new Error(
            "Authentication session or role changed; stale request will not be replayed"
        );
    }

    const baseURL = config.baseURL ?? apiClient.defaults.baseURL;
    if (
        !isUnsafeHttpMethod(config.method) ||
        !isTrustedApiUrl(config.url, baseURL) ||
        isCsrfEndpointUrl(config.url)
    ) {
        return config;
    }

    const csrfToken = await ensureCsrfToken();

    if (!hasMatchingSessionSnapshot(retriableConfig)) {
        throw new Error(
            "Authentication session or role changed before request dispatch"
        );
    }

    retriableConfig._csrfEpoch = getCsrfEpoch();
    setCsrfHeader(config, csrfToken);

    return config;
});

apiClient.interceptors.response.use(
    (response) => {
        return response;
    },

    async (error: AxiosError) => {
        const originalRequest = error.config as RetriableRequestConfig | undefined;

        if (!originalRequest) {
            return Promise.reject(error);
        }

        const responseData = error.response?.data as { code?: string } | undefined;
        const status = error.response?.status;
        const errorCode = responseData?.code;

        if (status === 403 && errorCode === "ACCOUNT_BLOCKED") {
            clearCsrfToken({ bumpAuthEpoch: true });
            useAuthStore.getState().logout();
            redirectToLogin("/login?reason=blocked");
            return Promise.reject(error);
        }

        if (status === 403 && typeof errorCode === "string" && errorCode.startsWith("CSRF_")) {
            const baseURL = originalRequest.baseURL ?? apiClient.defaults.baseURL;
            const canRetryExpiredCsrf =
                errorCode === "CSRF_TOKEN_EXPIRED" &&
                !originalRequest._csrfRetry &&
                isUnsafeHttpMethod(originalRequest.method) &&
                isTrustedApiUrl(originalRequest.url, baseURL) &&
                !isCsrfEndpointUrl(originalRequest.url) &&
                hasMatchingSessionSnapshot(originalRequest);

            if (!canRetryExpiredCsrf) {
                return Promise.reject(error);
            }

            originalRequest._csrfRetry = true;
            try {
                if (originalRequest._csrfEpoch === getCsrfEpoch()) {
                    await refreshCsrfToken();
                } else {
                    await ensureCsrfToken();
                }

                if (!hasMatchingSessionSnapshot(originalRequest)) {
                    return Promise.reject(error);
                }

                removeCsrfHeader(originalRequest);
                return apiClient(originalRequest);
            } catch {
                return Promise.reject(error);
            }
        }

        const isLoginRequest = originalRequest.url?.includes("/auth/login");
        const isRefreshRequest = originalRequest.url?.includes("/auth/refresh");
        const isCsrfRequest = isCsrfEndpointUrl(originalRequest.url);

        if (
            status === 401 &&
            !originalRequest._retry &&
            !isLoginRequest &&
            !isRefreshRequest &&
            !isCsrfRequest
        ) {
            if (!hasMatchingSessionSnapshot(originalRequest)) {
                return Promise.reject(error);
            }

            originalRequest._retry = true;

            try {
                const requestAuthEpoch = originalRequest._authEpoch ?? getAuthSessionEpoch();
                if (
                    !inFlightRefreshPromise ||
                    inFlightRefreshAuthEpoch !== requestAuthEpoch
                ) {
                    inFlightRefreshAuthEpoch = requestAuthEpoch;
                    inFlightRefreshPromise = apiClient
                        .post(API_ROUTES.AUTH.REFRESH)
                        .then(() => undefined)
                        .finally(() => {
                            if (inFlightRefreshAuthEpoch === requestAuthEpoch) {
                                inFlightRefreshPromise = null;
                            }
                        });
                }

                await inFlightRefreshPromise;

                if (!hasMatchingSessionSnapshot(originalRequest)) {
                    return Promise.reject(error);
                }

                removeCsrfHeader(originalRequest);
                return apiClient(originalRequest);
            } catch (refreshError) {
                clearCsrfToken({ bumpAuthEpoch: true });
                useAuthStore.getState().logout();
                redirectToLogin("/login");
                return Promise.reject(refreshError);
            }
        }

        return Promise.reject(error);
    }
);

export default apiClient;
