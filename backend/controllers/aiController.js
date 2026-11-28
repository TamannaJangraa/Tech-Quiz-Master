import { getAuth } from "@clerk/express";

const OPTION_KEYS = ["A", "B", "C", "D"];
const ALLOWED_LEVELS = ["Basic", "Intermediate", "Advanced"];
const MIN_COUNT = 3;
const MAX_COUNT = 20;

// OpenAI-compatible configuration. Keys stay on the server only.
// Works with any OpenAI-compatible provider: OpenAI, Groq, Google Gemini,
// OpenRouter, etc. Set AI_PROVIDER for clearer error messages.
const normalizeProvider = (value) => {
  const raw = (value || "").trim().toLowerCase();
  if (!raw) return "OpenAI";
  // Accept common spellings/variants and normalise for display.
  const map = {
    groq: "Groq",
    gemini: "Gemini",
    google: "Gemini",
    openai: "OpenAI",
    openrouter: "OpenRouter",
  };
  return map[raw] || (raw.charAt(0).toUpperCase() + raw.slice(1));
};

const getAIConfig = () => {
  const apiKey = process.env.OPENAI_API_KEY || process.env.AI_API_KEY || "";
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const provider = normalizeProvider(process.env.AI_PROVIDER);

  // Safe diagnostics: provider, model, and whether a key exists — never the key.
  console.log(
    `[AI] provider=${provider} model=${model} baseUrl=${baseUrl} key=${apiKey ? "present" : "MISSING"}`
  );

  return { apiKey, baseUrl, model, provider };
};

const normalizeText = (value) =>
  typeof value === "string" ? value.trim() : "";

// Strip markdown fences and parse the model's JSON payload.
const parseJsonPayload = (content) => {
  if (typeof content !== "string") return null;

  let text = content.trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) text = fenceMatch[1].trim();

  const firstBracket = text.search(/[[{]/);
  if (firstBracket > 0) text = text.slice(firstBracket);

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// Validates and normalises raw model output into the Quiz schema shape.
// Returns only questions that pass every rule (4 unique options, one correct).
export const normalizeAIQuestions = (raw, limit = MAX_COUNT) => {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.questions)
      ? raw.questions
      : [];

  const seen = new Set();
  const valid = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;

    const question = normalizeText(item.question);
    if (!question) continue;

    const options = Array.isArray(item.options)
      ? item.options.map(normalizeText)
      : [];

    if (options.length !== 4 || options.some((opt) => !opt)) continue;

    const uniqueOptions = new Set(options.map((opt) => opt.toLowerCase()));
    if (uniqueOptions.size !== 4) continue;

    // Resolve the correct option index from any accepted shape.
    let correctIndex = -1;

    if (OPTION_KEYS.includes(String(item.answerKey).toUpperCase())) {
      correctIndex = OPTION_KEYS.indexOf(String(item.answerKey).toUpperCase());
    } else if (Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex <= 3) {
      correctIndex = item.correctIndex;
    } else {
      const correctText = normalizeText(item.correctAnswer).toLowerCase();
      if (correctText) {
        correctIndex = options.findIndex((opt) => opt.toLowerCase() === correctText);
      }
    }

    // Exactly one correct answer is required.
    if (correctIndex < 0) continue;

    const dedupeKey = question.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    valid.push({
      question,
      options,
      answerKey: OPTION_KEYS[correctIndex],
      explanation: normalizeText(item.explanation) || `The correct answer is "${options[correctIndex]}".`,
    });

    if (valid.length >= limit) break;
  }

  return valid;
};

const buildPrompt = (technology, level, count) => `You are an expert technical quiz author.
Create exactly ${count} multiple-choice questions about "${technology}" at ${level} difficulty.

Rules:
- Exactly 4 options per question.
- Exactly ONE option is correct; the others must be plausible but clearly wrong.
- All questions must be distinct and unique (no duplicates or rephrasing).
- Base every question strictly on the topic "${technology}" at ${level} level.
- The "explanation" must briefly justify the correct answer.

Respond with ONLY a JSON object (no markdown, no commentary) in this exact shape:
{
  "questions": [
    {
      "question": "string",
      "options": ["option A", "option B", "option C", "option D"],
      "correctIndex": 0,
      "explanation": "string"
    }
  ]
}`;

// ========================================
// GENERATE AI QUIZ (ADMIN ONLY)
// ========================================

export const generateQuiz = async (req, res) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const technology = normalizeText(req.body?.technology);
    const level = normalizeText(req.body?.level);
    const count = Number(req.body?.count);

    // Server-side validation of all incoming data.
    if (!technology || technology.length > 60) {
      return res.status(400).json({ success: false, message: "A valid topic/technology is required" });
    }
    if (!ALLOWED_LEVELS.includes(level)) {
      return res.status(400).json({ success: false, message: `Level must be one of: ${ALLOWED_LEVELS.join(", ")}` });
    }
    if (!Number.isInteger(count) || count < MIN_COUNT || count > MAX_COUNT) {
      return res.status(400).json({
        success: false,
        message: `Number of questions must be between ${MIN_COUNT} and ${MAX_COUNT}`,
      });
    }

    const { apiKey, baseUrl, model, provider } = getAIConfig();

    // Clear setup message instead of crashing when no key is configured.
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        code: "AI_NOT_CONFIGURED",
        message: "AI quiz generation is not configured. Add OPENAI_API_KEY (or AI_API_KEY) to the backend environment variables and restart the server.",
      });
    }

    if (typeof fetch !== "function") {
      return res.status(500).json({ success: false, message: "This Node.js version does not support fetch. Upgrade to Node 18+." });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    let response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.8,
          messages: [
            { role: "system", content: "You generate high-quality technical MCQs and respond with strict JSON only." },
            { role: "user", content: buildPrompt(technology, level, count) },
          ],
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeout);
      const aborted = err?.name === "AbortError";
      return res.status(aborted ? 504 : 502).json({
        success: false,
        message: aborted
          ? "The AI request timed out. Please try again."
          : "Could not reach the AI service. Check the API key and network.",
      });
    }
    clearTimeout(timeout);

    if (!response.ok) {
      const status = response.status;
      let detail = "";
      try {
        const body = await response.json();
        detail = body?.error?.message || "";
      } catch {
        detail = "";
      }

      if (status === 429) {
        const isQuota =
          detail?.toLowerCase().includes("credit") ||
          detail?.toLowerCase().includes("quota") ||
          detail?.toLowerCase().includes("insufficient");

        return res.status(429).json({
          success: false,
          code: isQuota ? "AI_INSUFFICIENT_CREDITS" : "AI_RATE_LIMIT",
          message: isQuota
            ? `${provider} account has no credits/quota left. ${detail} Add credits or switch to a free provider (Groq / Gemini) by updating AI_PROVIDER, AI_BASE_URL and AI_MODEL.`
            : `${provider} free-tier rate limit reached. Wait a moment and try again, or switch to a different AI provider.`,
        });
      }
      if (status === 401 || status === 403) {
        return res.status(502).json({ success: false, message: `${provider} rejected the API key. Verify OPENAI_API_KEY / AI_API_KEY.` });
      }
      return res.status(502).json({
        success: false,
        message: detail ? `AI service error: ${detail}` : "The AI service returned an error. Please try again.",
      });
    }

    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    const parsed = parseJsonPayload(content);

    if (!parsed) {
      return res.status(502).json({ success: false, message: "The AI returned an unreadable response. Please try again." });
    }

    // Some models wrap the array in an object even with json_object mode.
    const rawQuestions = Array.isArray(parsed) ? parsed : parsed.questions;
    const questions = normalizeAIQuestions(rawQuestions, count);

    if (questions.length === 0) {
      return res.status(502).json({
        success: false,
        message: "The AI response failed validation (no valid questions). Please try again.",
      });
    }

    return res.json({
      success: true,
      requested: count,
      generated: questions.length,
      questions,
    });
  } catch (err) {
    console.error("AI GENERATE ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to generate quiz" });
  }
};
