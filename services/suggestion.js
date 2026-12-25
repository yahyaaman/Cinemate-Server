import { env } from "../config/env.js";
import { HttpError } from "../utils/http.js";

const API = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 12_000;
// Used when the primary model is overloaded or has been retired.
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

const generate = async (model, request) => {
  const response = await fetch(`${API}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": env.googleApiKey,
    },
    body: request,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.json().catch(() => null);
  const title = body?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (!response.ok || !title) {
    throw new Error(`${response.status} ${body?.error?.message ?? "no title"}`);
  }
  return title.slice(0, 200);
};

export const suggestTitle = async ({ mood, mediaType, exclude }) => {
  if (!env.googleApiKey) {
    throw new HttpError(503, "Suggestions are not configured on this server");
  }

  const kind = mediaType === "tv" ? "TV show" : "movie";
  const prompt = [
    `Suggest one random ${mood} ${kind}.`,
    exclude.length ? `Do not suggest any of: ${exclude.join("; ")}.` : "",
    "Reply with the title only, without the year, quotes or any other text.",
  ].join(" ");

  const request = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 1.2, maxOutputTokens: 2048 },
  });

  let failure;
  for (const model of [env.geminiModel, FALLBACK_MODEL]) {
    try {
      return await generate(model, request);
    } catch (error) {
      failure = error;
      console.error(`Suggestion failed (${model}):`, error.message);
    }
  }
  throw new HttpError(502, "Could not get a suggestion. Please try again.", {
    cause: failure,
  });
};
