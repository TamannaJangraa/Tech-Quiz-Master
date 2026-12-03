import Result from "../model/Result.js";
import Quiz from "../model/Quiz.js";
import User from "../model/user.js";
import mongoose from "mongoose";
import { randomInt } from "crypto";
import { getAuth } from "@clerk/express";
import {
  resolveQuizSettings,
  toPublicSettings,
  sanitizeCheatingEvents,
  getResultStatus,
  isResultDeclared,
  SUBMISSION_TYPES,
} from "../utils/quizSettings.js";

const OPTION_KEYS = ["A", "B", "C", "D"];

// Small grace so a submission triggered exactly at the timer boundary (or by
// the anti-cheat auto-submit as time runs out) is not rejected by flight time.
const EXPIRY_GRACE_MS = 60 * 1000;

// Fields a student is allowed to receive. Score, answer review and analytics
// are omitted unless the result is publicly declared for this student.
const toStudentResult = (result, now = new Date()) => {
  const obj = result?.toObject ? result.toObject() : { ...(result || {}) };
  delete obj.questionSnapshot;

  const resultStatus = getResultStatus(obj, now);
  const declared = resultStatus === "declared";

  const safe = {
    _id: obj._id,
    quizId: obj.quizId,
    technology: obj.technology,
    level: obj.level,
    playerName: obj.playerName,
    totalQuestions: obj.totalQuestions,
    startDate: obj.startDate,
    createdAt: obj.createdAt,
    status: obj.status,
    timeTaken: obj.timeTaken,
    submissionType: obj.submissionType || "manual",
    resultStatus,
    resultVisibilityMode: obj.resultVisibilityMode || "instant",
    declarationScheduledAt: obj.declarationScheduledAt || null,
  };

  if (declared) {
    safe.correct = obj.correct;
    safe.wrong = obj.wrong;
    safe.answerReview = obj.answerReview || [];
  }

  return safe;
};

// Cryptographically seeded Fisher-Yates shuffle so every student (and every
// re-attempt) gets an unpredictable, independent ordering.
const shuffle = (items) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

// Produces the private, persisted snapshot for one attempt: questions in a
// randomised order, each question's options randomised, and the answer key
// recomputed so the original correct option stays correct at its new position.
const buildShuffledSnapshot = (questions) =>
  shuffle(questions).map((question) => {
    const correctIndex = OPTION_KEYS.indexOf(question.answerKey);
    const withFlags = question.options.map((text, index) => ({
      text,
      isCorrect: index === correctIndex,
    }));

    const shuffledOptions = shuffle(withFlags);
    const newCorrectIndex = shuffledOptions.findIndex((option) => option.isCorrect);

    return {
      questionId: question._id,
      question: question.question,
      options: shuffledOptions.map((option) => option.text),
      answerKey: OPTION_KEYS[newCorrectIndex] || OPTION_KEYS[0],
      explanation: question.explanation || "",
    };
  });

// Client-safe projection: never exposes answerKey or explanation before submit.
const toClientQuestions = (snapshot) =>
  snapshot.map((item) => ({
    _id: item.questionId,
    question: item.question,
    options: item.options,
  }));

// Create a trusted attempt using the quiz stored in MongoDB. The browser only
// receives the quiz ID; grading data remains in a private server-side snapshot.
export const startQuizAttempt = async (req, res) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const { quizId, playerName } = req.body || {};
    if (!quizId || typeof playerName !== "string" || !playerName.trim()) {
      return res.status(400).json({ success: false, message: "A valid quiz and player name are required" });
    }

    const quiz = await Quiz.findById(quizId).lean();
    if (!quiz) return res.status(404).json({ success: false, message: "Quiz not found" });
    if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      return res.status(400).json({ success: false, message: "This quiz has no questions" });
    }

    const canonicalPlayerName = playerName.trim().slice(0, 80);
    const userExists = await User.exists({ clerkID: userId });
    if (!userExists) {
      return res.status(503).json({
        success: false,
        message: "Your account profile is not ready. Please retry before starting the quiz.",
      });
    }

    // The authenticated account already exists because `protect` provisioned
    // it. Use the required quiz name only to fill a missing name; never create
    // a user from a submitted playerName or overwrite a saved profile name.
    await User.updateOne(
      {
        clerkID: userId,
        $or: [
          { fullName: { $exists: false } },
          { fullName: null },
          { fullName: "" },
          { fullName: /^\s*$/ },
        ],
      },
      { $set: { fullName: canonicalPlayerName } }
    );

    const startDate = new Date();
    const durationSeconds = Math.max(60, Number(quiz.timeLimit) * 60);
    const expiresAt = new Date(startDate.getTime() + durationSeconds * 1000);

    // Randomised, persisted once per attempt. Refresh/resume never reshuffles.
    const questionSnapshot = buildShuffledSnapshot(quiz.questions);

    const settings = resolveQuizSettings(quiz);

    const result = await Result.create({
      userId,
      quizId: quiz._id,
      playerName: canonicalPlayerName,
      technology: quiz.technology,
      level: quiz.level,
      totalQuestions: questionSnapshot.length,
      correct: 0,
      wrong: 0,
      timeTaken: 0,
      startDate,
      expiresAt,
      questionSnapshot,
      status: "pending",
      quizSettings: settings,
      resultVisibilityMode: settings.resultVisibility.mode,
      declarationScheduledAt: settings.resultVisibility.declarationAt,
      resultDeclared: settings.resultVisibility.mode === "instant",
    });

    return res.status(201).json({
      success: true,
      result: {
        _id: result._id,
        startDate: result.startDate,
        expiresAt: result.expiresAt,
        settings: toPublicSettings(settings),
        questions: toClientQuestions(questionSnapshot),
      },
    });
  } catch (err) {
    console.error("START ATTEMPT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to start quiz attempt" });
  }
};

// Returns the already-persisted questions for an in-progress attempt so the
// browser can resume without reshuffling. Owner-scoped, safe projection only.
export const getMyAttempt = async (req, res) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const { attemptId } = req.params;
    if (!mongoose.isValidObjectId(attemptId)) {
      return res.status(400).json({ success: false, message: "Invalid attempt ID" });
    }

    const attempt = await Result.findOne({ _id: attemptId, userId })
      .select("+questionSnapshot")
      .lean();
    if (!attempt) return res.status(404).json({ success: false, message: "Quiz attempt not found" });

    return res.json({
      success: true,
      attempt: {
        _id: attempt._id,
        status: attempt.status,
        technology: attempt.technology,
        level: attempt.level,
        startDate: attempt.startDate,
        expiresAt: attempt.expiresAt,
        questions: toClientQuestions(attempt.questionSnapshot || []),
      },
    });
  } catch (err) {
    console.error("GET ATTEMPT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load attempt" });
  }
};

// Only accept question IDs and option keys. Scores, metadata, and answer reviews
// supplied by the browser are intentionally ignored.
export const createMyResult = async (req, res) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const { attemptId, answers, submissionType, cheatingEvents } = req.body || {};
    if (!attemptId || !Array.isArray(answers)) {
      return res.status(400).json({ success: false, message: "Attempt ID and answers are required" });
    }

    const attempt = await Result.findOne({ _id: attemptId, userId }).select("+questionSnapshot");
    if (!attempt) return res.status(404).json({ success: false, message: "Quiz attempt not found" });

    // Idempotent response for a repeated submit after a network retry.
    if (attempt.status === "submitted") {
      return res.status(200).json({ success: true, result: toStudentResult(attempt) });
    }
    if (!attempt.questionSnapshot?.length) {
      return res.status(409).json({ success: false, message: "This attempt cannot be graded. Please start a new quiz." });
    }

    const now = new Date();
    const expiryTime = attempt.expiresAt ? attempt.expiresAt.getTime() : null;
    const timeExpired = expiryTime !== null && now.getTime() > expiryTime;
    // Allow a short grace after expiry so a submission fired exactly on the
    // timer boundary (or by the anti-cheat auto-submit) still reaches the server.
    if (timeExpired && now.getTime() > expiryTime + EXPIRY_GRACE_MS) {
      return res.status(410).json({ success: false, message: "Quiz time has expired. This attempt can no longer be submitted." });
    }

    // Authoritative quiz settings for validation + declaration snapshot.
    const quiz = attempt.quizId ? await Quiz.findById(attempt.quizId).lean() : null;
    const settings = quiz
      ? resolveQuizSettings(quiz)
      : resolveQuizSettings({ settings: attempt.quizSettings || undefined });
    const antiCheatingEnabled = settings.antiCheating.enabled;

    // Suspicious-activity events: the server re-validates, re-numbers and
    // bounds everything, so the frontend can never inflate the count.
    const events = antiCheatingEnabled ? sanitizeCheatingEvents(cheatingEvents) : [];
    const violationCount = events.length;

    // Only honour the requested submission type when it is a recognised value.
    let resolvedSubmissionType = SUBMISSION_TYPES.includes(submissionType) ? submissionType : "manual";
    if (resolvedSubmissionType === "cheating_auto_submit" && !antiCheatingEnabled) {
      resolvedSubmissionType = "manual";
    }
    if (resolvedSubmissionType === "manual" && timeExpired) {
      resolvedSubmissionType = "time_expired";
    }

    const cheatingDetected = resolvedSubmissionType === "cheating_auto_submit" || violationCount > 0;
    const autoSubmissionReason =
      resolvedSubmissionType === "cheating_auto_submit"
        ? `Automatically submitted after reaching the maximum of ${settings.antiCheating.maxViolations} suspicious activity warnings.`
        : resolvedSubmissionType === "time_expired"
          ? "Automatically submitted because the quiz time limit was reached."
          : "";

    const submittedById = new Map();
    for (const item of answers) {
      if (!item || !item.questionId || !OPTION_KEYS.includes(item.selectedOption)) continue;
      submittedById.set(String(item.questionId), item.selectedOption);
    }

    const answerReview = attempt.questionSnapshot.map((question) => {
      const selectedKey = submittedById.get(String(question.questionId)) || "";
      const selectedIndex = OPTION_KEYS.indexOf(selectedKey);
      const correctIndex = OPTION_KEYS.indexOf(question.answerKey);
      const selectedAnswer = selectedIndex >= 0 ? question.options[selectedIndex] : "";
      const correctAnswer = correctIndex >= 0 ? question.options[correctIndex] : "";
      return {
        question: question.question,
        selectedAnswer,
        correctAnswer,
        isCorrect: Boolean(selectedKey) && selectedKey === question.answerKey,
        explanation: question.explanation || `The correct answer is "${correctAnswer}".`,
      };
    });

    const correct = answerReview.filter((item) => item.isCorrect).length;
    const timeTaken = Math.max(0, Math.min(
      Math.floor((now.getTime() - attempt.startDate.getTime()) / 1000),
      attempt.expiresAt ? Math.floor((attempt.expiresAt.getTime() - attempt.startDate.getTime()) / 1000) : Number.MAX_SAFE_INTEGER
    ));
    const updatedAttempt = await Result.findOneAndUpdate(
      { _id: attempt._id, userId, status: "pending" },
      {
        $set: {
          correct,
          wrong: attempt.totalQuestions - correct,
          timeTaken,
          answerReview,
          status: "submitted",
          submissionType: resolvedSubmissionType,
          cheatingDetected,
          violationCount,
          cheatingEvents: events,
          autoSubmissionReason,
          quizSettings: settings,
          resultVisibilityMode: settings.resultVisibility.mode,
          declarationScheduledAt: settings.resultVisibility.declarationAt,
          resultDeclared: settings.resultVisibility.mode === "instant",
        },
      },
      { new: true, runValidators: true }
    );

    if (!updatedAttempt) {
      const alreadySubmitted = await Result.findOne({ _id: attempt._id, userId, status: "submitted" });
      if (alreadySubmitted) return res.status(200).json({ success: true, result: toStudentResult(alreadySubmitted) });
      return res.status(409).json({ success: false, message: "This attempt has already been submitted" });
    }

    return res.status(200).json({ success: true, result: toStudentResult(updatedAttempt) });
  } catch (err) {
    console.error("CREATE RESULT ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to save result" });
  }
};

export const getMyResults = async (req, res) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const results = await Result.find({
      userId,
      $or: [{ status: "submitted" }, { status: { $exists: false } }],
    })
      .sort({ createdAt: -1 })
      .select("-questionSnapshot");

    // Score/answers/analytics are stripped for any result the declaration
    // rules do not make public yet — enforced here, not in the UI.
    const now = new Date();
    return res.json({
      success: true,
      results: results.map((result) => toStudentResult(result, now)),
    });
  } catch (err) {
    console.error("GET RESULTS ERROR:", err);
    return res.status(500).json({ success: false, message: "Failed to load results" });
  }
};

// ========================================
// PERSONALIZED PERFORMANCE ANALYSIS
// ========================================

const percentOf = (correct, total) =>
  total > 0 ? Math.round((correct / total) * 100) : 0;

// Pure computation over a student's own submitted attempts. Kept separate from
// the request handler so the metric logic stays easy to verify. Returns null
// when there is no history so callers can render an empty state.
export const computeAnalysisMetrics = (results) => {
  if (!Array.isArray(results) || results.length === 0) return null;

  const attempts = results.map((result, index) => ({
    index: index + 1,
    technology: result.technology,
    level: result.level,
    correct: result.correct || 0,
    wrong: result.wrong || 0,
    totalQuestions: result.totalQuestions || 0,
    percentage: percentOf(result.correct || 0, result.totalQuestions || 0),
    createdAt: result.createdAt,
  }));

  const totalAttempts = attempts.length;
  const totalCorrect = attempts.reduce((sum, a) => sum + a.correct, 0);
  const totalQuestions = attempts.reduce(
    (sum, a) => sum + a.totalQuestions,
    0
  );

  const averageScore = Math.round(
    attempts.reduce((sum, a) => sum + a.percentage, 0) / totalAttempts
  );
  const overallAccuracy = percentOf(totalCorrect, totalQuestions);
  const bestScore = Math.max(...attempts.map((a) => a.percentage));

  // Trend: compare the recent half of attempts with the earlier half.
  let trendDirection = "stable";
  let trendDelta = 0;

  if (totalAttempts >= 2) {
    const splitIndex = Math.ceil(totalAttempts / 2);
    const earlier = attempts.slice(0, splitIndex);
    const recent = attempts.slice(splitIndex);

    const avg = (list) =>
      list.reduce((sum, a) => sum + a.percentage, 0) / list.length;

    const earlierAvg = earlier.length ? avg(earlier) : 0;
    const recentAvg = recent.length ? avg(recent) : earlierAvg;

    trendDelta = Math.round(recentAvg - earlierAvg);

    if (trendDelta >= 5) trendDirection = "improving";
    else if (trendDelta <= -5) trendDirection = "declining";
    else trendDirection = "stable";
  }

  // Topic (= technology/subject) wise breakdown.
  const topicMap = new Map();
  for (const attempt of attempts) {
    const key = attempt.technology;
    const entry =
      topicMap.get(key) || {
        technology: key,
        attempts: 0,
        correct: 0,
        totalQuestions: 0,
      };

    entry.attempts += 1;
    entry.correct += attempt.correct;
    entry.totalQuestions += attempt.totalQuestions;
    topicMap.set(key, entry);
  }

  const topics = [...topicMap.values()]
    .map((entry) => ({
      technology: entry.technology,
      attempts: entry.attempts,
      correct: entry.correct,
      totalQuestions: entry.totalQuestions,
      accuracy: percentOf(entry.correct, entry.totalQuestions),
    }))
    .sort((a, b) => b.accuracy - a.accuracy);

  const strengths = topics.filter((topic) => topic.accuracy >= 70);
  const weaknesses = topics.filter((topic) => topic.accuracy < 60);

  // Recommendations with a suggested practice level per weak topic.
  const recommendations = weaknesses.map((topic) => {
    const suggestedLevel = topic.accuracy < 40 ? "Basic" : "Intermediate";

    return {
      technology: topic.technology,
      accuracy: topic.accuracy,
      attempts: topic.attempts,
      suggestedLevel,
      message: `Revise ${topic.technology.toUpperCase()} — you averaged ${topic.accuracy}% across ${topic.attempts} attempt(s). Start with ${suggestedLevel} level.`,
    };
  });

  return {
    overall: {
      totalAttempts,
      averageScore,
      overallAccuracy,
      bestScore,
      trendDirection,
      trendDelta,
    },
    trend: attempts.map((attempt) => ({
      index: attempt.index,
      percentage: attempt.percentage,
      technology: attempt.technology,
      level: attempt.level,
      createdAt: attempt.createdAt,
    })),
    topics,
    strengths,
    weaknesses,
    recommendations,
  };
};

const emptyAnalysis = {
  overall: {
    totalAttempts: 0,
    averageScore: 0,
    overallAccuracy: 0,
    bestScore: 0,
    trendDirection: "stable",
    trendDelta: 0,
  },
  trend: [],
  topics: [],
  strengths: [],
  weaknesses: [],
  recommendations: [],
  recommendedQuizzes: [],
};

// Every statistic here is derived from the signed-in student's own submitted
// attempts only. Nothing is mocked and no other user's data is ever included.
export const getMyAnalysis = async (req, res) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const allResults = await Result.find({
      userId,
      $or: [{ status: "submitted" }, { status: { $exists: false } }],
    })
      .sort({ createdAt: 1 })
      .select("-questionSnapshot")
      .lean();

    // Analytics must never be derived from results the student cannot see yet
    // (scheduled-undeclared or admin-only attempts are excluded entirely).
    const now = new Date();
    const results = allResults.filter((result) => isResultDeclared(result, now));

    const metrics = computeAnalysisMetrics(results);

    // Graceful empty state for students with no history.
    if (!metrics) {
      return res.json({ success: true, analysis: emptyAnalysis });
    }

    // Recommend real quizzes from the existing database for weak topics.
    let recommendedQuizzes = [];

    if (metrics.weaknesses.length > 0) {
      const weakTechnologies = metrics.weaknesses.map(
        (topic) => topic.technology
      );
      const suggestedByTech = new Map(
        metrics.recommendations.map((rec) => [
          rec.technology,
          rec.suggestedLevel,
        ])
      );

      const quizDocs = await Quiz.find({
        technology: { $in: weakTechnologies },
      })
        .select("technology level timeLimit questions")
        .lean();

      recommendedQuizzes = quizDocs
        .map((quiz) => ({
          _id: quiz._id,
          technology: quiz.technology,
          level: quiz.level,
          timeLimit: quiz.timeLimit,
          totalQuestions: quiz.questions?.length || 0,
        }))
        .sort((a, b) => {
          const aPreferred =
            a.level === suggestedByTech.get(a.technology) ? 0 : 1;
          const bPreferred =
            b.level === suggestedByTech.get(b.technology) ? 0 : 1;
          if (aPreferred !== bPreferred) return aPreferred - bPreferred;
          return a.technology.localeCompare(b.technology);
        })
        .slice(0, 6);
    }

    return res.json({
      success: true,
      analysis: { ...metrics, recommendedQuizzes },
    });
  } catch (err) {
    console.error("GET ANALYSIS ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load performance analysis",
    });
  }
};

// ========================================
// GET LEADERBOARD
// ========================================

export const getLeaderboard = async (req, res) => {
  try {
    const now = new Date();
    const results = await Result.aggregate([
      // ========================================
      // ONLY SUBMITTED RESULTS
      // OLD RESULTS WITHOUT STATUS ALSO ALLOWED
      // ========================================

      {
        $match: {
          $or: [
            {
              status: "submitted",
            },
            {
              status: {
                $exists: false,
              },
            },
          ],
        },
      },

      // ========================================
      // ONLY PUBLICLY DECLARED RESULTS
      // admin_only is never public; scheduled results are public only once
      // their declaration time has passed (server time) or an admin declared
      // them early. Legacy results (no mode) default to instant/visible.
      // ========================================

      {
        $match: {
          $or: [
            { resultVisibilityMode: { $in: [null, "instant"] } },
            { resultDeclared: true },
            {
              $and: [
                { resultVisibilityMode: "scheduled" },
                { declarationScheduledAt: { $ne: null, $lte: now } },
              ],
            },
          ],
        },
      },

      // ========================================
      // CALCULATE PERCENTAGE
      // ========================================

      {
        $addFields: {
          percentage: {
            $cond: [
              {
                $gt: ["$totalQuestions", 0],
              },
              {
                $multiply: [
                  {
                    $divide: [
                      "$correct",
                      "$totalQuestions",
                    ],
                  },
                  100,
                ],
              },
              0,
            ],
          },
        },
      },

      // ========================================
      // HIGHEST SCORE FIRST
      // ========================================

      {
        $sort: {
          percentage: -1,
          correct: -1,
          createdAt: 1,
        },
      },

      // ========================================
      // BEST RESULT PER USER + QUIZ
      // ========================================

      {
        $group: {
          _id: {
            userId: "$userId",
            technology: "$technology",
            level: "$level",
          },

          userId: {
            $first: "$userId",
          },

          playerName: {
            $first: "$playerName",
          },

          technology: {
            $first: "$technology",
          },

          level: {
            $first: "$level",
          },

          correct: {
            $first: "$correct",
          },

          wrong: {
            $first: "$wrong",
          },

          totalQuestions: {
            $first: "$totalQuestions",
          },

          percentage: {
            $first: "$percentage",
          },

          createdAt: {
            $first: "$createdAt",
          },
        },
      },

      // ========================================
      // GET USER DETAILS
      // ========================================

      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "clerkID",
          as: "user",
        },
      },

      {
        $unwind: {
          path: "$user",
          preserveNullAndEmptyArrays: true,
        },
      },

      // ========================================
      // USER NAME
      // ========================================

      {
        $addFields: {
          userName: {
            $ifNull: [
              "$user.fullName",
              {
                $ifNull: [
                  "$playerName",
                  "Unknown Player",
                ],
              },
            ],
          },
        },
      },

      // ========================================
      // FINAL SORT
      // ========================================

      {
        $sort: {
          technology: 1,
          level: 1,
          percentage: -1,
          correct: -1,
          createdAt: 1,
        },
      },

      // ========================================
      // FINAL FIELDS
      // ========================================

      {
        $project: {
          _id: 0,
          userId: 1,
          userName: 1,
          playerName: 1,
          technology: 1,
          level: 1,
          correct: 1,
          wrong: 1,
          totalQuestions: 1,
          percentage: 1,
          createdAt: 1,
        },
      },
    ]);

    res.json({
      success: true,
      results,
    });
  } catch (err) {
    console.error("LEADERBOARD ERROR:", err);

    res.status(500).json({
      success: false,
      message: "Failed to load leaderboard",
    });
  }
};
