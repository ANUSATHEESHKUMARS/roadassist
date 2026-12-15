import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { BadRequest } from "../shared/errors/BadRequestError.ts";
import { resolveGeminiConfig } from "../application/constants/aiConfig.ts";

async function testGemini(): Promise<void> {

    const { apiKey, model } = resolveGeminiConfig();


    if (!apiKey || !model) {
        throw new BadRequest("Gemini configuration is missing");
    }

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
        model,
        contents: "Why does a car battery become weak?"
    });

    console.log(response.text);
}

testGemini().catch((error: unknown) => {
    console.error("Gemini request failed:", error);
    process.exitCode = 1;
});