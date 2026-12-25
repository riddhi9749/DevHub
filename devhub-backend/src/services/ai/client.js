// The only file that talks to the AI provider (Google Gemini, free tier).
// Everything else calls complete(). To use another provider, change this file only.
const HttpError = require("../../utils/HttpError");

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

function settings() {
    const model = process.env.AI_MODEL || DEFAULT_MODEL;
    return {
        apiKey: process.env.GEMINI_API_KEY || "",
        model,
        url: process.env.AI_API_URL || `${BASE_URL}/${encodeURIComponent(model)}:generateContent`,
        timeoutMs: Number(process.env.AI_TIMEOUT_MS) || 45000
    };
}

const isConfigured = () => Boolean(settings().apiKey);

// Sends one prompt and returns the text of the answer. Provider problems become clean HttpErrors,
// so the frontend can show a clear message and the provider's details never reach the browser.
async function complete({ system, prompt, maxTokens = 600, temperature = 0.6 }) {
    const { apiKey, model, url, timeoutMs } = settings();
    if (!apiKey) {
        throw new HttpError(503, "The AI assistant isn't set up on this server yet. Add GEMINI_API_KEY to the backend .env file and restart it.", null, "AI_NOT_CONFIGURED");
    }

    const generationConfig = { temperature, maxOutputTokens: maxTokens + 1024 };
    // Gemini 2.5 models "think" first and that uses up the token budget: turn it off for these short tasks
    if (/2\.5-(flash|flash-lite)/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig
            }),
            signal: controller.signal
        });
    } catch (error) {
        if (error.name === "AbortError") throw new HttpError(504, "The AI took too long to answer. Please try again.", null, "AI_TIMEOUT");
        console.error("AI request failed:", error.message);
        throw new HttpError(502, "The AI service can't be reached right now. Please try again shortly.", null, "AI_UNAVAILABLE");
    } finally {
        clearTimeout(timer);
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        const detail = data?.error?.message || "(no details)";
        console.error(`AI provider error ${response.status}:`, detail);
        if (response.status === 401 || response.status === 403 || (response.status === 400 && /api key/i.test(detail))) {
            throw new HttpError(502, "The server's AI key was rejected. Check GEMINI_API_KEY in the backend .env file.", null, "AI_AUTH");
        }
        if (response.status === 429 || response.status === 503) {
            throw new HttpError(429, "The AI service is busy or the free limit was reached. Please try again in a minute.", null, "AI_BUSY");
        }
        throw new HttpError(502, "The AI service returned an error. Please try again.", null, "AI_UNAVAILABLE");
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts) ? parts.map((part) => part.text || "").join("").trim() : "";
    if (!text) throw new HttpError(502, "The AI returned an empty answer. Please try again.", null, "AI_BAD_RESPONSE");
    return text;
}

module.exports = { complete, isConfigured };
