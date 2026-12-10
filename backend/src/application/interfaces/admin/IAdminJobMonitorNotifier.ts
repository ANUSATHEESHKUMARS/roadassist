export interface AdminJobUpdatedEventPayload {
    jobType: "emergency" | "scheduled";
    jobId: string;
    status?: string;
    event?: string;
    updatedAt: string;
}

export interface IAdminJobMonitorNotifier {
    notifyJobUpdated(
        payload: Omit<AdminJobUpdatedEventPayload, "updatedAt"> & {
            updatedAt?: string;
        }
    ): void;
}

