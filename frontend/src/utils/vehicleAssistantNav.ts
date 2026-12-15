import type { ServiceRecommendationItem } from "@/types/user/vehicleAssistant";

export function buildEmergencyAssistPath(params: {
  vehicleId?: string;
  recommendation: ServiceRecommendationItem;
  userProblemSummary?: string;
}): string {
  const search = new URLSearchParams();
  if (params.vehicleId) {
    search.set("vehicleId", params.vehicleId);
  }
  if (params.recommendation.emergencyIssueCategory) {
    search.set(
      "issueCategory",
      params.recommendation.emergencyIssueCategory
    );
  }
  const titleSource =
    params.recommendation.subcategoryName ??
    params.recommendation.categoryName ??
    "Roadside issue assistance";
  search.set("issueTitle", titleSource.slice(0, 100));

  const desc = (
    params.userProblemSummary?.trim() || params.recommendation.reason
  ).slice(0, 400);
  if (desc) {
    search.set("issueDescription", desc);
  }

  return `/user/emergency?${search.toString()}`;
}

export function buildScheduledBookingPath(params: {
  vehicleId?: string;
  recommendation: ServiceRecommendationItem;
  userProblemSummary?: string;
}): string {
  const search = new URLSearchParams();
  if (params.vehicleId) {
    search.set("vehicleId", params.vehicleId);
  }
  if (params.recommendation.categoryName) {
    search.set("serviceType", params.recommendation.categoryName);
  }
  const problem = (
    params.userProblemSummary?.trim() || params.recommendation.reason
  ).slice(0, 400);
  if (problem) {
    search.set("problem", problem);
  }

  return `/user/book-service?${search.toString()}`;
}

