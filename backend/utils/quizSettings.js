// Shared, side-effect-free helpers for quiz anti-cheating settings and result
// visibility. Every read path goes through `resolveQuizSettings` so quizzes
// created before these features existed keep behaving exactly as before.

export const RESULT_VISIBILITY_MODES = ["instant", "scheduled", "admin_only"];

export const SUBMISSION_TYPES = ["manual", "time_expired", "cheating_auto_submit"];

// Only these browser signals are accepted. Webcam/microphone/unrelated data is
// never collected.
export const CHEATING_EVENT_TYPES = ["tab_switch", "window_blur", "fullscreen_exit"];

export const DEFAULT_ANTI_CHEATING = {
  enabled: false,
  maxViolations: 3,
  warningEnabled: true,
  autoSubmitOnLimit: true,
  fullscreenRequired: false,
};

export const DEFAULT_RESULT_VISIBILITY = {
  mode: "instant",
  declarationAt: null,
};

const toPositiveInt = (value, fallback) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(Math.floor(num), 50);
};

const toDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Normalises any stored/partial settings object into a fully-populated one.
// Works for `.lean()` documents and for documents created before the field
// existed (both yield safe, backward-compatible defaults).
export const resolveQuizSettings = (quiz) => {
  const raw = (quiz && quiz.settings) || {};
  const ac = raw.antiCheating || {};
  const rv = raw.resultVisibility || {};

  return {
    antiCheating: {
      enabled: ac.enabled === true,
      maxViolations: toPositiveInt(ac.maxViolations, DEFAULT_ANTI_CHEATING.maxViolations),
      warningEnabled: ac.warningEnabled !== false,
      autoSubmitOnLimit: ac.autoSubmitOnLimit !== false,
      fullscreenRequired: ac.fullscreenRequired === true,
    },
    resultVisibility: {
      mode: RESULT_VISIBILITY_MODES.includes(rv.mode) ? rv.mode : "instant",
      declarationAt: toDate(rv.declarationAt),
    },
  };
};

// Builds a sanitised settings object from untrusted request input, always
// falling back to safe defaults.
export const sanitizeQuizSettings = (input) => {
  const raw = input && typeof input === "object" ? input : {};
  const ac = raw.antiCheating && typeof raw.antiCheating === "object" ? raw.antiCheating : {};
  const rv = raw.resultVisibility && typeof raw.resultVisibility === "object" ? raw.resultVisibility : {};

  const mode = RESULT_VISIBILITY_MODES.includes(rv.mode) ? rv.mode : DEFAULT_RESULT_VISIBILITY.mode;
  const declarationAt = mode === "scheduled" ? toDate(rv.declarationAt) : null;

  return {
    antiCheating: {
      enabled: ac.enabled === true,
      maxViolations: toPositiveInt(ac.maxViolations, DEFAULT_ANTI_CHEATING.maxViolations),
      warningEnabled: ac.warningEnabled !== false,
      autoSubmitOnLimit: ac.autoSubmitOnLimit !== false,
      fullscreenRequired: ac.fullscreenRequired === true,
    },
    resultVisibility: {
      mode,
      declarationAt,
    },
  };
};

// Server-side decision: may a student see the score/answers/rank of this
// attempt right now? Legacy results without visibility fields default to
// instant (fully visible), preserving previous behaviour.
export const isResultDeclared = (result, now = new Date()) => {
  const mode = result?.resultVisibilityMode || "instant";
  if (mode === "admin_only") return false;
  if (mode === "instant") return true;
  if (result?.resultDeclared === true) return true;
  const at = result?.declarationScheduledAt
    ? new Date(result.declarationScheduledAt).getTime()
    : null;
  return at !== null && !Number.isNaN(at) && now.getTime() >= at;
};

// Student-facing declaration status.
export const getResultStatus = (result, now = new Date()) => {
  const mode = result?.resultVisibilityMode || "instant";
  if (mode === "admin_only") return "confidential";
  if (isResultDeclared(result, now)) return "declared";
  return result?.declarationScheduledAt ? "scheduled" : "awaiting";
};

// Validates client-reported suspicious-activity events. The server assigns the
// violation numbers itself and bounds the list so the count can never be
// inflated by the browser.
export const sanitizeCheatingEvents = (events) => {
  if (!Array.isArray(events)) return [];

  const cleaned = [];
  for (const event of events.slice(0, 200)) {
    if (!event || typeof event !== "object") continue;
    if (!CHEATING_EVENT_TYPES.includes(event.eventType)) continue;

    const timestamp = toDate(event.timestamp) || new Date();
    cleaned.push({
      eventType: event.eventType,
      timestamp,
      violationNumber: cleaned.length + 1,
    });
  }
  return cleaned;
};

// Trimmed, student-safe subset of settings (no admin-only concepts).
export const toPublicSettings = (settings) => ({
  antiCheating: {
    enabled: settings.antiCheating.enabled,
    maxViolations: settings.antiCheating.maxViolations,
    warningEnabled: settings.antiCheating.warningEnabled,
    fullscreenRequired: settings.antiCheating.fullscreenRequired,
  },
  resultVisibility: {
    mode: settings.resultVisibility.mode,
    declarationAt:
      settings.resultVisibility.mode === "scheduled"
        ? settings.resultVisibility.declarationAt
        : null,
  },
});
