import { createContext, useContext } from "react";
import type { VideoCallUiPhase } from "@/components/emergency/VideoCallInterface";

export interface EmergencyVideoCallContextValue {
    phase: VideoCallUiPhase;
    activeRequestId: string | null;
    startVideoCall: (requestId: string, customerName?: string) => Promise<void>;
    endVideoCall: () => void;
}

export const EmergencyVideoCallContext =
    createContext<EmergencyVideoCallContextValue | null>(null);

export function useEmergencyVideoCall() {
    const ctx = useContext(EmergencyVideoCallContext);
    if (!ctx) {
        throw new Error(
            "useEmergencyVideoCall must be used inside EmergencyVideoCallProvider"
        );
    }
    return ctx;
}

