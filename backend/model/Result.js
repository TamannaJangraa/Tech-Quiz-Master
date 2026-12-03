import mongoose from "mongoose";

const answerReviewSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true },
  selectedAnswer: { type: String, default: "" },
  correctAnswer: { type: String, default: "" },
  isCorrect: { type: Boolean, default: false },
  explanation: { type: String, default: "" },
}, { _id: false });

// This snapshot is written by the server when an attempt starts. It is never
// returned by normal Result queries and is the sole source used for grading.
const questionSnapshotSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  question: { type: String, required: true },
  options: { type: [String], required: true },
  answerKey: { type: String, enum: ["A", "B", "C", "D"], required: true },
  explanation: { type: String, default: "" },
}, { _id: false });

// One suspicious-activity record. The violation number is assigned on the
// server, never trusted from the browser.
const cheatingEventSchema = new mongoose.Schema({
  eventType: { type: String, enum: ["tab_switch", "window_blur", "fullscreen_exit"], required: true },
  timestamp: { type: Date, required: true },
  violationNumber: { type: Number, required: true, min: 1 },
}, { _id: false });

const resultSchema = new mongoose.Schema({
  userId: { type: String, required: true, trim: true, index: true },
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", required: false, index: true },
  playerName: { type: String, required: true, trim: true },
  technology: { type: String, required: true, trim: true, lowercase: true },
  level: { type: String, enum: ["Basic", "Intermediate", "Advanced"], required: true },
  totalQuestions: { type: Number, required: true, min: 0, default: 0 },
  correct: { type: Number, required: true, min: 0, default: 0 },
  wrong: { type: Number, required: true, min: 0, default: 0 },
  timeTaken: { type: Number, min: 0, default: 0 },
  startDate: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, default: null },
  questionSnapshot: { type: [questionSnapshotSchema], default: [], select: false },
  answerReview: { type: [answerReviewSchema], default: [] },
  status: { type: String, enum: ["pending", "submitted"], default: "pending", index: true },

  // ---- Anti-cheating / submission metadata (backward-compatible defaults) ----
  submissionType: {
    type: String,
    enum: ["manual", "time_expired", "cheating_auto_submit"],
    default: "manual",
  },
  cheatingDetected: { type: Boolean, default: false },
  violationCount: { type: Number, min: 0, default: 0 },
  cheatingEvents: { type: [cheatingEventSchema], default: [] },
  autoSubmissionReason: { type: String, default: "" },
  // Snapshot of the anti-cheating settings enforced during the attempt.
  quizSettings: { type: mongoose.Schema.Types.Mixed, default: null },

  // ---- Result declaration / visibility snapshot ----
  // Legacy results (no value stored) are treated as "instant" => fully visible.
  resultVisibilityMode: {
    type: String,
    enum: ["instant", "scheduled", "admin_only"],
    default: "instant",
  },
  declarationScheduledAt: { type: Date, default: null },
  // Admin override / instant-declaration flag.
  resultDeclared: { type: Boolean, default: false },
}, { timestamps: true });

resultSchema.index({ quizId: 1, status: 1 });

resultSchema.index({ userId: 1, status: 1 });
resultSchema.index({ technology: 1, level: 1 });

export default mongoose.models.Result || mongoose.model("Result", resultSchema);
