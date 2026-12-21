import { useCallback, useEffect, useRef, useState } from "react";
import { getApiErrorMessage } from "@/api/apiError";
import {
  createCoalescedRefreshScheduler,
  type DashboardSocketLike,
} from "@/hooks/useUserDashboard";
import { adminDashboardService } from "@/services/admin/adminDashboardService";
import { socket } from "@/services/socket/socket";
import { useAuthStore } from "@/store/authStore";
import type { AdminDashboardData } from "@/types/admin/dashboard";

export const ADMIN_DASHBOARD_SOCKET_EVENTS = [
  "admin_job_updated",
  "admin_complaint_updated",
] as const;

export function attachAdminDashboardSocketListeners(
  targetSocket: DashboardSocketLike,
  onAdminUpdate: () => void,
  onReconnect: () => void
): () => void {
  const handleAdminEvent = () => {
    onAdminUpdate();
  };

  const handleConnect = () => {
    onReconnect();
  };

  for (const eventName of ADMIN_DASHBOARD_SOCKET_EVENTS) {
    targetSocket.on(eventName, handleAdminEvent);
  }
  targetSocket.on("connect", handleConnect);

  return () => {
    for (const eventName of ADMIN_DASHBOARD_SOCKET_EVENTS) {
      targetSocket.off(eventName, handleAdminEvent);
    }
    targetSocket.off("connect", handleConnect);
  };
}

export interface UseAdminDashboardResult {
  data: AdminDashboardData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string;
  refresh: () => Promise<void>;
}

interface AdminDashboardFetchState {
  identity: string;
  data: AdminDashboardData | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string;
}

export function useAdminDashboard(): UseAdminDashboardResult {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const userId = user?.userId ?? null;
  const activeRole = user?.activeRole ?? null;
  const isEligibleAdmin = Boolean(
    isAuthenticated && userId && activeRole === "admin"
  );
  const currentIdentity = isEligibleAdmin ? `${userId}:${activeRole}` : "";

  const [state, setState] = useState<AdminDashboardFetchState>({
    identity: currentIdentity,
    data: null,
    isLoading: isEligibleAdmin,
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
      options?: {
        background?: boolean;
        signal?: AbortSignal;
        isCancelled?: () => boolean;
      }
    ) => {
      if (!targetIdentity) {
        return;
      }

      const seq = ++requestSeqRef.current;
      const isBackground = Boolean(options?.background);
      const isStale = () =>
        !mountedRef.current ||
        Boolean(options?.signal?.aborted) ||
        Boolean(options?.isCancelled?.()) ||
        requestSeqRef.current !== seq ||
        activeIdentityRef.current !== targetIdentity;

      try {
        const result = await adminDashboardService.getDashboard(
          options?.signal
        );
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

    const controller = new AbortController();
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
        signal: controller.signal,
        isCancelled: () => cancelled,
      });
    }, 0);

    return () => {
      cancelled = true;
      controller.abort();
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

    const detach = attachAdminDashboardSocketListeners(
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

  if (!isEligibleAdmin) {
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

