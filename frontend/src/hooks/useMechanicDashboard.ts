import { useCallback, useEffect, useRef, useState } from "react";
import { getApiErrorMessage } from "@/api/apiError";
import {
  createCoalescedRefreshScheduler,
  type DashboardSocketLike,
} from "@/hooks/useUserDashboard";
import { mechanicDashboardService } from "@/services/mechanic/mechanicDashboardService";
import { socket } from "@/services/socket/socket";
import { useAuthStore } from "@/store/authStore";
import type {
  MechanicDashboardData,
  MechanicRevenueRange,
} from "@/types/mechanic/dashboard";

export const MECHANIC_DASHBOARD_SOCKET_EVENTS = [
  "emergency_payment_updated",
  "emergency_request_cancelled",
  "mechanic_complaint_updated",
] as const;

export function attachMechanicDashboardSocketListeners(
  targetSocket: DashboardSocketLike,
  onUpdate: () => void,
  onReconnect: () => void
): () => void {
  const handleUpdate = () => {
    onUpdate();
  };

  const handleConnect = () => {
    onReconnect();
  };

  for (const eventName of MECHANIC_DASHBOARD_SOCKET_EVENTS) {
    targetSocket.on(eventName, handleUpdate);
  }
  targetSocket.on("connect", handleConnect);

  return () => {
    for (const eventName of MECHANIC_DASHBOARD_SOCKET_EVENTS) {
      targetSocket.off(eventName, handleUpdate);
    }
    targetSocket.off("connect", handleConnect);
  };
}

export interface UseMechanicDashboardResult {
  data: MechanicDashboardData | null;
  range: MechanicRevenueRange;
  setRange: (nextRange: MechanicRevenueRange) => void;
  isLoading: boolean;
  isRefreshing: boolean;
  isRangeLoading: boolean;
  error: string;
  refresh: () => Promise<void>;
}

interface MechanicDashboardFetchState {
  identity: string;
  data: MechanicDashboardData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isRangeLoading: boolean;
  error: string;
}

export function useMechanicDashboard(
  initialRange: MechanicRevenueRange = "6m"
): UseMechanicDashboardResult {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const userId = user?.userId ?? null;
  const activeRole = user?.activeRole ?? null;
  const isEligibleMechanic = Boolean(
    isAuthenticated && userId && activeRole === "mechanic"
  );
  const currentIdentity = isEligibleMechanic ? `${userId}:${activeRole}` : "";

  const [range, setRangeState] = useState<MechanicRevenueRange>(initialRange);
  const [state, setState] = useState<MechanicDashboardFetchState>({
    identity: currentIdentity,
    data: null,
    isLoading: isEligibleMechanic,
    isRefreshing: false,
    isRangeLoading: false,
    error: "",
  });

  const mountedRef = useRef<boolean>(true);
  const requestSeqRef = useRef<number>(0);
  const activeIdentityRef = useRef<string>(currentIdentity);
  const activeRangeRef = useRef<MechanicRevenueRange>(range);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    activeIdentityRef.current = currentIdentity;
  }, [currentIdentity]);

  useEffect(() => {
    activeRangeRef.current = range;
  }, [range]);

  const fetchDashboard = useCallback(
    async (
      targetIdentity: string,
      targetRange: MechanicRevenueRange,
      options?: {
        background?: boolean;
        rangeChange?: boolean;
        isCancelled?: () => boolean;
      }
    ) => {
      if (!targetIdentity) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const seq = ++requestSeqRef.current;
      const isBackground = Boolean(options?.background);
      const isRangeChange = Boolean(options?.rangeChange);

      const isStale = () =>
        !mountedRef.current ||
        controller.signal.aborted ||
        Boolean(options?.isCancelled?.()) ||
        requestSeqRef.current !== seq ||
        activeIdentityRef.current !== targetIdentity ||
        activeRangeRef.current !== targetRange;

      try {
        const result = await mechanicDashboardService.getDashboard(
          targetRange,
          controller.signal
        );
        if (isStale()) {
          return;
        }
        setState({
          identity: targetIdentity,
          data: result,
          isLoading: false,
          isRefreshing: false,
          isRangeLoading: false,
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
          isRangeLoading: false,
          error:
            (isBackground || isRangeChange) &&
            prev.identity === targetIdentity &&
            prev.data !== null
              ? message
              : message,
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!currentIdentity) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      requestSeqRef.current += 1;
      return;
    }

    let cancelled = false;
    activeRangeRef.current = range;

    queueMicrotask(() => {
      if (cancelled || !mountedRef.current) {
        return;
      }
      setState((prev) => {
        const sameIdentity = prev.identity === currentIdentity;
        const hasData = sameIdentity && prev.data !== null;
        return {
          identity: currentIdentity,
          data: sameIdentity ? prev.data : null,
          isLoading: !hasData,
          isRefreshing: false,
          isRangeLoading: hasData,
          error: sameIdentity ? prev.error : "",
        };
      });
      void fetchDashboard(currentIdentity, range, {
        rangeChange: true,
        isCancelled: () => cancelled,
      });
    });

    return () => {
      cancelled = true;
      abortControllerRef.current?.abort();
    };
  }, [currentIdentity, range, fetchDashboard]);

  useEffect(() => {
    if (!currentIdentity) {
      return;
    }

    let cancelled = false;
    const scheduler = createCoalescedRefreshScheduler(() => {
      if (cancelled || !mountedRef.current) {
        return;
      }
      setState((prev) =>
        prev.identity === currentIdentity && prev.data !== null
          ? { ...prev, isRefreshing: true }
          : prev
      );
      void fetchDashboard(currentIdentity, activeRangeRef.current, {
        background: true,
        isCancelled: () => cancelled,
      });
    }, 250);

    const detach = attachMechanicDashboardSocketListeners(
      socket,
      () => scheduler.schedule(),
      () => scheduler.schedule()
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduler.schedule();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      scheduler.cancel();
      detach();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentIdentity, fetchDashboard]);

  const setRange = useCallback((nextRange: MechanicRevenueRange) => {
    activeRangeRef.current = nextRange;
    setRangeState(nextRange);
  }, []);

  const refresh = useCallback(async () => {
    const targetIdentity = activeIdentityRef.current;
    if (!targetIdentity) {
      return;
    }

    setState((prev) => {
      const sameIdentity = prev.identity === targetIdentity;
      const hasData = sameIdentity && prev.data !== null;
      return {
        identity: targetIdentity,
        data: sameIdentity ? prev.data : null,
        isLoading: !hasData,
        isRefreshing: hasData,
        isRangeLoading: false,
        error: "",
      };
    });

    await fetchDashboard(targetIdentity, activeRangeRef.current, {
      background: true,
    });
  }, [fetchDashboard]);

  if (!currentIdentity) {
    return {
      data: null,
      range,
      setRange,
      isLoading: false,
      isRefreshing: false,
      isRangeLoading: false,
      error: "",
      refresh,
    };
  }

  const isStaleIdentity = state.identity !== currentIdentity;
  return {
    data: isStaleIdentity ? null : state.data,
    range,
    setRange,
    isLoading: isStaleIdentity ? true : state.isLoading,
    isRefreshing: isStaleIdentity ? false : state.isRefreshing,
    isRangeLoading: isStaleIdentity ? false : state.isRangeLoading,
    error: isStaleIdentity ? "" : state.error,
    refresh,
  };
}

