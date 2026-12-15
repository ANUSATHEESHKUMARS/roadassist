import type { EmergencyIssueCategory } from "@/types/emergencyRequest";

export type AssistantUrgency = "low" | "medium" | "high" | "critical";

export interface ServiceRecommendationItem {
  categoryId: string;
  subcategoryId?: string;
  reason: string;
  categoryName?: string;
  subcategoryName?: string;
  recommendedFlow?: "emergency" | "scheduled";
  emergencyIssueCategory?: EmergencyIssueCategory;
}

export interface AssistantSafetyAlert {
  isCritical: boolean;
  callPublicEmergency: boolean;
  requiresEmergencyAssistance: boolean;
  emergencyIssueCategory?: EmergencyIssueCategory;
  matchedSignals: string[];
}

export interface VehicleAssistantRequest {
  vehicleId: string;
  message: string;
  conversationId?: string;
}

export interface VehicleAssistantResponse {
  conversationId: string;
  disclaimer: string;
  fallbackUsed: boolean;
  conversationSaved: boolean;
  safetyAlert: AssistantSafetyAlert;
  message: string;
  possibleCauses: string[];
  followUpQuestions: string[];
  recommendations: ServiceRecommendationItem[];
  urgency: AssistantUrgency;
  safetyAdvice: string[];
}

export interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  analysis?: Omit<
    VehicleAssistantResponse,
    "conversationId" | "message"
  >;
}

