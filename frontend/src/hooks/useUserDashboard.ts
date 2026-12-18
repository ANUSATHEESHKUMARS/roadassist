import { useCallback, useEffect, useRef, useState } from "react";
import { getApiErrorMessage } from "@/api/apiError";
import { socket } from "@/services/socket/socket";
import { userDashboardService } from "@/services/user/userDashboardService";
import { useAuthStore } from "@/store/authStore";
import type { UserDashboardData } from "@/types/user/dashboard";

export const USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS = [
  "emergency_status_updated",
  "emergency_request_accepted",
  "emergency_travel_started",
  "emergency_mechanic_arrived",
  "emergency_inspection_updated",
  "emergency_estimate_updated",
  "emergency_payment_updated",
  "emergency_repair_updated",
  "emergency_request_cancelled",
] as const;

export interface DashboardSocketLike {
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
  off: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export function attachUserDashboardSocketListeners(
  targetSocket: DashboardSocketLike,
  onEmergencyUpdate: () => void,
  onReconnect: () => void
): () => void {
  const handleEmergencyEvent = () => {
    onEmergencyUpdate();
  };

  const handleConnect = () => {
    onReconnect();
  };

  for (const eventName of USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS) {
    targetSocket.on(eventName, handleEmergencyEvent);
  }
  targetSocket.on("connect", handleConnect);

  return () => {
    for (const eventName of USER_DASHBOARD_EMERGENCY_SOCKET_EVENTS) {
      targetSocket.off(eventName, handleEmergencyEvent);
    }
    targetSocket.off("connect", handleConnect);
  };
}

export function createCoalescedRefreshScheduler(
  triggerRefresh: () => void,
  delayMs = 250
) {
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const schedule = () => {
    if (timerId !== null) {
      return;
    }
    timerId = setTimeout(() => {
      timerId = null;
      triggerRefresh();
    }, delayMs);
  };

  const cancel = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  return { schedule, cancel };
}

export interface UseUserDashboardResult {
  data: UserDashboardData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string;
  refresh: () => Promise<void>;
}

interface DashboardFetchState {
  identity: string;
  data: UserDashboardData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string;
}

export function useUserDashboard(): UseUserDashboardResult {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const userId = user?.userId ?? null;
  const activeRole = user?.activeRole ?? null;
  const isEligibleUser = Boolean(
    isAuthenticated && userId && activeRole === "user"
  );
  const currentIdentity = isEligibleUser ? `${userId}:${activeRole}` : "";

  const [state, setState] = useState<DashboardFetchState>({
    identity: currentIdentity,
    data: null,
    isLoading: isEligibleUser,
    isRefreshing: false,
    error: "",
  });

  const mountedRef = useRef<boolean>(true);
  const requestSeqRef = useRef<number>(0);
  const activeIdentityRef = useRef<string>(currentIdentity);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    activeIdentityRef.current = currentIdentity;
  }, [currentIdentity]);

  const fetchForIdentity = useCallback(
    async (
      targetIdentity: string,
      options?: { background?: boolean; isCancelled?: () => boolean }
    ) => {
      if (!targetIdentity) {
        return;
      }

      const seq = ++requestSeqRef.current;
      const isBackground = Boolean(options?.background);
      const isStale = () =>
        !mountedRef.current ||
        Boolean(options?.isCancelled?.()) ||
        requestSeqRef.current !== seq ||
        activeIdentityRef.current !== targetIdentity;

      try {
        const result = await userDashboardService.getDashboard();
        if (isStale()) {
          return;
        }
        setState({
          identity: targetIdentity,
          data: result,
          isLoading: false,
          isRefreshing: false,
          error: "",
        });
      } catch (err: unknown) {
        if (isStale()) {
          return;
        }
        const message = getApiErrorMessage(err);
        setState((prev) => ({
          identity: targetIdentity,
          data: prev.identity === targetIdentity ? prev.data : null,
          isLoading: false,
          isRefreshing: false,
          error:
            isBackground && prev.identity === targetIdentity && prev.data !== null
              ? prev.error
              : message,
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!currentIdentity) {
      requestSeqRef.current += 1;
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setState((prev) => ({
        identity: currentIdentity,
        data: prev.identity === currentIdentity ? prev.data : null,
        isLoading:
          prev.identity !== currentIdentity || prev.data === null,
        isRefreshing:
          prev.identity === currentIdentity && prev.data !== null,
        error: "",
      }));
      void fetchForIdentity(currentIdentity, {
        background: false,
        isCancelled: () => cancelled,
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentIdentity, fetchForIdentity]);

  useEffect(() => {
    if (!currentIdentity) {
      return;
    }

    let cancelled = false;
    const scheduler = createCoalescedRefreshScheduler(() => {
      if (cancelled) return;
      setState((prev) =>
        prev.identity === currentIdentity
          ? { ...prev, isRefreshing: true }
          : prev
      );
      void fetchForIdentity(currentIdentity, {
        background: true,
        isCancelled: () => cancelled,
      });
    }, 250);

    const detach = attachUserDashboardSocketListeners(
      socket,
      scheduler.schedule,
      scheduler.schedule
    );

    return () => {
      cancelled = true;
      scheduler.cancel();
      detach();
    };
  }, [currentIdentity, fetchForIdentity]);

  const refresh = useCallback(async () => {
    if (!currentIdentity) {
      return;
    }
    const isBackground =
      state.identity === currentIdentity && state.data !== null;
    setState((prev) => ({
      identity: currentIdentity,
      data: prev.identity === currentIdentity ? prev.data : null,
      isLoading: !isBackground,
      isRefreshing: isBackground,
      error: isBackground ? prev.error : "",
    }));
    await fetchForIdentity(currentIdentity, { background: isBackground });
  }, [currentIdentity, fetchForIdentity, state.data, state.identity]);

  if (!isEligibleUser) {
    return {
      data: null,
      isLoading: false,
      isRefreshing: false,
      error: "",
      refresh,
    };
  }

  const isSameIdentity = state.identity === currentIdentity;

  return {
    data: isSameIdentity ? state.data : null,
    isLoading: isSameIdentity ? state.isLoading : true,
    isRefreshing: isSameIdentity ? state.isRefreshing : false,
    error: isSameIdentity ? state.error : "",
    refresh,
  };
}
