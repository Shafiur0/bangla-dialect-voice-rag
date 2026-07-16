import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
const openRouterKey = process.env.OPENROUTER_API_KEY;

/**
 * Generates a 768-dimensional text embedding vector using Gemini's text-embedding-004 model.
 * Supports OpenRouter API or direct Google Gen AI SDK.
 */
export async function getEmbedding(text: string): Promise<number[]> {
  // Standard sanitization: remove excess spacing and newlines
  const sanitizedText = text.replace(/\s+/g, " ").trim();
  if (!sanitizedText) {
    throw new Error("Cannot embed an empty string.");
  }

  // 1. If OpenRouter Key is configured, use OpenRouter embeddings endpoint
  if (openRouterKey && openRouterKey !== "your_openrouter_api_key_here") {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openRouterKey}`,
        },
        body: JSON.stringify({
          model: "google/gemini-embedding-001",
          input: sanitizedText,
        }),
      });

      const data = await response.json();
      if (response.ok && data?.data?.[0]?.embedding) {
        return data.data[0].embedding;
      }
      throw new Error(
        data?.error?.message || "Invalid response structure from OpenRouter embeddings."
      );
    } catch (error) {
      console.error("Error generating embedding from OpenRouter:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to generate embedding via OpenRouter.";
      throw new Error(errorMessage);
    }
  }

  // 2. Otherwise, fall back to native Gemini if configured
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error(
      "No embedding credentials configured. Please add either OPENROUTER_API_KEY or GEMINI_API_KEY to your .env.local file."
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "text-embedding-004" });

  try {
    const result = await model.embedContent(sanitizedText);
    if (result && result.embedding && result.embedding.values) {
      return result.embedding.values;
    }
    throw new Error("Invalid response received from Gemini embedding service.");
  } catch (error) {
    console.error("Error generating embedding from Gemini:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Failed to generate embedding.";
    throw new Error(errorMessage);
  }
}
