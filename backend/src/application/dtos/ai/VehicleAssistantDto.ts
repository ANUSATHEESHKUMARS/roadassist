import type { EmergencyIssueCategory } from "../../../domain/User/entities/EmergencyRequest.js";
import type {
    FuelType,
    VehicleType,
} from "../../../domain/vehilce/Vehilce.ts";

export interface AnalyzeVehicleProblemInputDTO {
    vehicleId: string;
    message: string;
    conversationId?: string;
}

export interface VehicleContextDTO {
    vehicleType: VehicleType;
    brand: string;
    model: string;
    year: number;
    fuelType: FuelType;
}

export interface ServiceSubcategoryContextDTO {
    id: string;
    name: string;
    description?: string;
}

export interface ServiceCategoryContextDTO {
    id: string;
    name: string;
    description?: string;
    subcategories: ServiceSubcategoryContextDTO[];
}

export interface ConversationMessageDTO {
    role: "user" | "assistant";
    content: string;
}

export type AssistantUrgency =
    | "low"
    | "medium"
    | "high"
    | "critical";

export interface ServiceRecommendationDTO {
    categoryId: string;
    subcategoryId?: string;
    reason: string;
    categoryName?: string;
    subcategoryName?: string;
    recommendedFlow?: "emergency" | "scheduled";
    emergencyIssueCategory?: EmergencyIssueCategory;
}

export interface VehicleAnalysisInput {
    message: string;
    vehicle: VehicleContextDTO;
    categories: ServiceCategoryContextDTO[];
    history: ConversationMessageDTO[];
    safetyGuidance: string[];
}

export interface VehicleAnalysisResult {
    message: string;
    possibleCauses: string[];
    followUpQuestions: string[];
    recommendations: ServiceRecommendationDTO[];
    urgency: AssistantUrgency;
    safetyAdvice: string[];
}

export interface AssistantSafetyAlertDTO {
    isCritical: boolean;
    callPublicEmergency: boolean;
    requiresEmergencyAssistance: boolean;
    emergencyIssueCategory?: EmergencyIssueCategory;
    matchedSignals: string[];
}

export interface VehicleAssistantResponseDTO extends VehicleAnalysisResult {
    conversationId: string;
    disclaimer: string;
    fallbackUsed: boolean;
    conversationSaved: boolean;
    safetyAlert: AssistantSafetyAlertDTO;
}
