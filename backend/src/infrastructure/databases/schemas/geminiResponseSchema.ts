import { Type, type Schema } from "@google/genai";

export const geminiResponseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
        message: {
            type: Type.STRING,
            description:
                "Helpful response in the user's language (English or Malayalam) without guaranteed diagnosis claims.",
        },
        possibleCauses: {
            type: Type.ARRAY,
            description: "Possible non-binding mechanical or electrical causes.",
            items: {
                type: Type.STRING,
            },
        },
        followUpQuestions: {
            type: Type.ARRAY,
            description: "Targeted diagnostic follow-up questions to narrow down the issue.",
            items: {
                type: Type.STRING,
            },
        },
        recommendations: {
            type: Type.ARRAY,
            description: "Relevant RoadAssist service categories chosen only from provided catalog IDs.",
            items: {
                type: Type.OBJECT,
                properties: {
                    categoryId: {
                        type: Type.STRING,
                    },
                    subcategoryId: {
                        type: Type.STRING,
                    },
                    reason: {
                        type: Type.STRING,
                    },
                },
                required: ["categoryId", "reason"],
            },
        },
        urgency: {
            type: Type.STRING,
            enum: ["low", "medium", "high", "critical"],
        },
        safetyAdvice: {
            type: Type.ARRAY,
            description: "Immediate safety guidance and do-not-drive warnings when applicable.",
            items: {
                type: Type.STRING,
            },
        },
    },
    required: [
        "message",
        "possibleCauses",
        "followUpQuestions",
        "recommendations",
        "urgency",
        "safetyAdvice",
    ],
};
