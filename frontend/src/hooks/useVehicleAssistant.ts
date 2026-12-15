import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getApiErrorCode, getApiErrorMessage } from "@/api/apiError";
import { useOptionalToast } from "@/components/ui/toast/ToastProvider";
import { vehicleAssistantService } from "@/services/user/vehicleAssistantService";
import { getVehicles } from "@/services/VehicleService";
import type { Vehicle } from "@/types/user/vehicle";
import type { AssistantChatMessage } from "@/types/user/vehicleAssistant";

export function useVehicleAssistant() {
  const toast = useOptionalToast();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);
  const [vehiclesError, setVehiclesError] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isConversationExpired, setIsConversationExpired] = useState(false);
  const [inputMessage, setInputMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const sessionGenerationRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    async function fetchUserVehicles() {
      try {
        const response = await getVehicles();
        if (cancelled) {
          return;
        }
        const list: Vehicle[] = Array.isArray(response?.vehicles)
          ? response.vehicles
          : [];
        setVehicles(list);
        setVehiclesError(null);
        setSelectedVehicleId((prev) => {
          if (prev && list.some((v: Vehicle) => v.id === prev)) {
            return prev;
          }
          return list[0]?.id ?? "";
        });
      } catch (error: unknown) {
        if (!cancelled) {
          setVehiclesError(getApiErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setLoadingVehicles(false);
        }
      }
    }

    void fetchUserVehicles();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const loadVehicles = useCallback(() => {
    setLoadingVehicles(true);
    setVehiclesError(null);
    setRefreshTick((t) => t + 1);
  }, []);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId]
  );

  const startNewConversation = useCallback(() => {
    sessionGenerationRef.current += 1;
    inFlightRef.current = false;
    setIsSending(false);
    setConversationId(null);
    setIsConversationExpired(false);
    setMessages([]);
    setRequestError(null);
    setFailedPrompt(null);
  }, []);

  const selectVehicle = useCallback(
    (nextVehicleId: string) => {
      if (nextVehicleId === selectedVehicleId) {
        return;
      }
      sessionGenerationRef.current += 1;
      inFlightRef.current = false;
      setIsSending(false);
      setSelectedVehicleId(nextVehicleId);
      setConversationId(null);
      setIsConversationExpired(false);
      setMessages([]);
      setRequestError(null);
      setFailedPrompt(null);
      if (messages.length > 0) {
        toast?.showToast(
          "Vehicle changed — started a fresh assistant conversation.",
          "info"
        );
      }
    },
    [selectedVehicleId, messages.length, toast]
  );

  const sendMessage = useCallback(
    async (rawText?: string, options?: { isRetry?: boolean }) => {
      const text = (rawText ?? inputMessage).trim();
      if (!text || !selectedVehicleId || inFlightRef.current) {
        return;
      }

      const activeGeneration = sessionGenerationRef.current;
      const activeVehicleId = selectedVehicleId;
      const activeConversationId = conversationId;

      inFlightRef.current = true;
      setIsSending(true);
      setRequestError(null);
      setIsConversationExpired(false);
      setFailedPrompt(null);
      if (rawText === undefined) {
        setInputMessage("");
      }

      if (!options?.isRetry) {
        const userEntry: AssistantChatMessage = {
          id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "user",
          content: text,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, userEntry]);
      }

      try {
        const result = await vehicleAssistantService.analyzeProblem({
          vehicleId: activeVehicleId,
          message: text,
          ...(activeConversationId ? { conversationId: activeConversationId } : {}),
        });

        if (sessionGenerationRef.current !== activeGeneration) {
          return;
        }

        setConversationId(result.conversationId);
        const assistantEntry: AssistantChatMessage = {
          id: `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          content: result.message,
          createdAt: new Date().toISOString(),
          analysis: {
            disclaimer: result.disclaimer,
            fallbackUsed: result.fallbackUsed,
            conversationSaved: result.conversationSaved,
            safetyAlert: result.safetyAlert,
            possibleCauses: result.possibleCauses,
            followUpQuestions: result.followUpQuestions,
            recommendations: result.recommendations,
            urgency: result.urgency,
            safetyAdvice: result.safetyAdvice,
          },
        };
        setMessages((prev) => [...prev, assistantEntry]);

        if (!result.conversationSaved) {
          toast?.showToast(
            "Safety guidance shown below, but temporary conversation history could not be saved.",
            "warning"
          );
        }
      } catch (error: unknown) {
        if (sessionGenerationRef.current !== activeGeneration) {
          return;
        }
        const errorCode = getApiErrorCode(error);
        const isExpiredOrInvalidConv =
          errorCode === "CONVERSATION_EXPIRED" ||
          errorCode === "CONVERSATION_VEHICLE_MISMATCH" ||
          errorCode === "CONVERSATION_ACCESS_DENIED";

        if (isExpiredOrInvalidConv) {
          setConversationId(null);
          setIsConversationExpired(true);
          const expiredMessage =
            errorCode === "CONVERSATION_EXPIRED"
              ? "Your previous AI conversation expired after 30 minutes of inactivity. Previous context is no longer active—start a fresh conversation below."
              : getApiErrorMessage(error);
          setRequestError(expiredMessage);
          setFailedPrompt(text);
          toast?.showToast(expiredMessage, "warning");
        } else {
          const message = getApiErrorMessage(error);
          setRequestError(message);
          setFailedPrompt(text);
          toast?.showToast(message, "error");
        }
      } finally {
        if (sessionGenerationRef.current === activeGeneration) {
          inFlightRef.current = false;
          setIsSending(false);
        }
      }
    },
    [inputMessage, selectedVehicleId, conversationId, toast]
  );

  const retryLastPrompt = useCallback(() => {
    if (!failedPrompt || isSending) {
      return;
    }
    void sendMessage(failedPrompt, { isRetry: true });
  }, [failedPrompt, isSending, sendMessage]);

  return {
    vehicles,
    loadingVehicles,
    vehiclesError,
    reloadVehicles: loadVehicles,
    selectedVehicleId,
    selectedVehicle,
    selectVehicle,
    messages,
    conversationId,
    isConversationExpired,
    inputMessage,
    setInputMessage,
    isSending,
    requestError,
    failedPrompt,
    sendMessage,
    retryLastPrompt,
    startNewConversation,
  };
}
