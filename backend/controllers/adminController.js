import { getAuth } from "@clerk/express";
import ExcelJS from "exceljs";
import Quiz from "../model/Quiz.js";
import User from "../model/user.js";
import Result from "../model/Result.js";
import { syncUserFromClerk } from "../middleware/auth.js";
import {
  resolveQuizSettings,
  sanitizeQuizSettings,
  getResultStatus,
  RESULT_VISIBILITY_MODES,
} from "../utils/quizSettings.js";

const SUBMITTED_MATCH = {
  $or: [{ status: "submitted" }, { status: { $exists: false } }],
};

const quizLabel = (quiz) =>
  `${quiz?.technology ? quiz.technology : "Quiz"} - ${quiz?.level || ""}`.trim();

const submissionLabel = (type) => {
  if (type === "cheating_auto_submit") return "Auto-Submitted";
  if (type === "time_expired") return "Time Expired";
  return "Manual";
};

export const uploadQuiz = async (req, res) => {
  try {
    const { technology, level, timeLimit, questions, settings } = req.body;

    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const techLower = technology.toLowerCase();

    // Only overwrite settings when the request actually supplies them. A save
    // that omits `settings` (e.g. the AI generator) must NOT silently reset an
    // existing quiz's anti-cheating configuration back to the defaults.
    const settingsFields =
      settings !== undefined ? { settings: sanitizeQuizSettings(settings) } : {};

    const quiz = await Quiz.findOneAndUpdate(
      {
        technology: techLower,
        level,
      },
      {
        technology: techLower,
        level,
        timeLimit,
        questions,
        totalQuestions: questions.length,
        createdBy: userId,
        ...settingsFields,
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
      }
    );

    res.json({
      success: true,
      quiz,
    });

  } catch (err) {
    console.error("Error uploading quiz:", err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Student-facing quiz list: deliberately omit answerKey, answerText and explanations.
export const getPublicQuizzes = async (req, res) => {
  try {
    const quizzes = await Quiz.find()
      .sort({ createdAt: -1 })
      .select("technology level timeLimit settings questions.question questions.options")
      .lean();

    const safeQuizzes = quizzes.map((quiz) => {
      const settings = resolveQuizSettings(quiz);
      return {
        _id: quiz._id,
        technology: quiz.technology,
        level: quiz.level,
        timeLimit: quiz.timeLimit,
        totalQuestions: quiz.questions.length,
        // Student-safe settings only (anti-cheating + visibility mode/date).
        settings: {
          antiCheating: settings.antiCheating,
          resultVisibility: settings.resultVisibility,
        },
        questions: quiz.questions.map((question) => ({
          _id: question._id,
          question: question.question,
          options: question.options,
        })),
      };
    });

    return res.json({ success: true, quizzes: safeQuizzes });
  } catch (err) {
    console.error("Error getting public quizzes:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const getAllQuizzes = async (req, res) => {
  try {
    const quizzes = await Quiz.find().sort({
      createdAt: -1,
    });

    res.json({
      success: true,
      quizzes,
    });
  } catch (err) {
    console.error("Error getting quizzes:", err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const deleteQuiz = async (req, res) => {
  try {
    const { id } = req.params;

    const quiz = await Quiz.findByIdAndDelete(id);

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found",
      });
    }

    res.json({
      success: true,
      message: "Quiz deleted successfully",
    });
  } catch (err) {
    console.error("Error deleting quiz:", err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// UPDATE QUIZ
export const updateQuiz = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      technology,
      level,
      timeLimit,
      questions,
      settings,
    } = req.body;

    if (
      !technology ||
      !level ||
      !timeLimit ||
      !Array.isArray(questions)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz data",
      });
    }

    const quiz = await Quiz.findByIdAndUpdate(
      id,
      {
        technology: technology
          .toLowerCase()
          .trim(),

        level,

        timeLimit: Number(timeLimit),

        questions,

        totalQuestions: questions.length,

        ...(settings !== undefined
          ? { settings: sanitizeQuizSettings(settings) }
          : {}),
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found",
      });
    }

    res.json({
      success: true,
      message: "Quiz updated successfully",
      quiz,
    });
  } catch (err) {
    console.error(
      "Error updating quiz:",
      err
    );

    res.status(500).json({
      success: false,
      message:
        err.message || "Server error",
    });
  }
};

// ========================================
// TOGGLE STUDENT STATUS (Active/Inactive)
// ========================================
export const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Cannot modify status of an administrator",
      });
    }

    const nextStatus = user.status === "Inactive" ? "Active" : "Inactive";

    user.status = nextStatus;
    user.isLoggedIn = false;
    await user.save();

    return res.json({
      success: true,
      message: `User status changed to "${nextStatus}"`,
      user: {
        _id: user._id,
        status: user.status,
      },
    });
  } catch (err) {
    console.error("Toggle user status error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update user status",
    });
  }
};

// ========================================
// PROMOTE EXISTING USER TO ADMIN
// ========================================
export const promoteUserToAdmin = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const targetUser = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message:
          "No registered user found with that email. Ask the user to sign up first.",
      });
    }

    if (targetUser.role === "admin") {
      return res.status(409).json({
        success: false,
        message: "User is already an administrator",
      });
    }

    targetUser.role = "admin";
    await targetUser.save();

    return res.json({
      success: true,
      message: `${targetUser.fullName || targetUser.email} has been added as an administrator`,
      user: {
        _id: targetUser._id,
        email: targetUser.email,
        fullName: targetUser.fullName,
        role: targetUser.role,
      },
    });
  } catch (err) {
    console.error("Promote user to admin error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to promote user to admin",
    });
  }
};

// ========================================
// RECONCILE ORPHAN USERS (ADMIN)
// ========================================
//
// Safely backfills User documents for any Result.userId (Clerk ID) that has no
// matching User record. This repairs historical "Unknown Student" / "N/A" rows
// caused by users who started a quiz before any user record was provisioned.
// It never deletes or modifies quiz attempts.
export const reconcileOrphanUsers = async (req, res) => {
  try {
    // All distinct Clerk userIds that have at least one quiz attempt.
    const distinctUserIds = (await Result.distinct("userId")).filter(
      (id) => typeof id === "string" && id.startsWith("user_")
    );

    if (!distinctUserIds.length) {
      return res.json({
        success: true,
        message: "No quiz attempts found.",
        orphans: 0,
        provisioned: 0,
        failed: 0,
        users: [],
      });
    }

    // Existing User clerkIDs — used to find which Result userIds are orphans.
    const existingUsers = await User.find({ clerkID: { $in: distinctUserIds } })
      .select("clerkID")
      .lean();
    const existingClerkIds = new Set(existingUsers.map((u) => u.clerkID));

    const orphanIds = distinctUserIds.filter((id) => !existingClerkIds.has(id));

    const provisioned = [];
    const failed = [];

    for (const clerkId of orphanIds) {
      try {
        const user = await syncUserFromClerk(clerkId);
        if (user) {
          provisioned.push({
            clerkID: user.clerkID,
            email: user.email,
            fullName: user.fullName,
            username: user.username,
            role: user.role,
          });
        } else {
          failed.push({ clerkID: clerkId, reason: "Clerk sync returned null" });
        }
      } catch (err) {
        failed.push({ clerkID: clerkId, reason: err?.message || String(err) });
      }
    }

    return res.json({
      success: true,
      message: `Reconciliation complete: ${provisioned.length} provisioned, ${failed.length} failed.`,
      orphans: orphanIds.length,
      provisioned: provisioned.length,
      failed: failed.length,
      users: provisioned,
      failedUsers: failed,
    });
  } catch (err) {
    console.error("Reconcile orphan users error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to reconcile orphan users",
    });
  }
};

// ========================================
// RESULT MANAGEMENT (ADMIN)
// ========================================

// Aggregation expression: is a stored result currently declared/visible?
const declaredAggregation = (now) => ({
  $or: [
    { $eq: [{ $ifNull: ["$resultVisibilityMode", "instant"] }, "instant"] },
    { $eq: ["$resultDeclared", true] },
    {
      $and: [
        { $eq: ["$resultVisibilityMode", "scheduled"] },
        { $ne: [{ $ifNull: ["$declarationScheduledAt", null] }, null] },
        { $lte: ["$declarationScheduledAt", now] },
      ],
    },
  ],
});

const declarationStatusLabel = (status) => {
  if (status === "declared") return "Declared";
  if (status === "confidential") return "Admin Only";
  if (status === "scheduled") return "Scheduled";
  return "Awaiting Declaration";
};

const fetchStudentMap = async (userIds) => {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!uniqueIds.length) return new Map();
  const users = await User.find({ clerkID: { $in: uniqueIds } })
    .select("clerkID fullName username email")
    .lean();
  return new Map(users.map((user) => [user.clerkID, user]));
};

// One row per quiz: attempt counts, declaration mode/status and pending work.
export const getResultManagement = async (req, res) => {
  try {
    const now = new Date();

    const quizzes = await Quiz.find().sort({ createdAt: -1 }).lean();

    const counts = await Result.aggregate([
      { $match: SUBMITTED_MATCH },
      {
        $group: {
          _id: "$quizId",
          totalAttempts: { $sum: 1 },
          declaredAttempts: { $sum: { $cond: [declaredAggregation(now), 1, 0] } },
          suspiciousAttempts: { $sum: { $cond: ["$cheatingDetected", 1, 0] } },
          autoSubmittedAttempts: {
            $sum: { $cond: [{ $eq: ["$submissionType", "cheating_auto_submit"] }, 1, 0] },
          },
        },
      },
    ]);

    const byQuiz = new Map(counts.map((row) => [String(row._id), row]));

    const data = quizzes.map((quiz) => {
      const settings = resolveQuizSettings(quiz);
      const stat = byQuiz.get(String(quiz._id)) || {};
      const { mode, declarationAt } = settings.resultVisibility;

      let declarationStatus = "Declared";
      if (mode === "admin_only") declarationStatus = "Admin Only";
      else if (mode === "scheduled") {
        declarationStatus =
          declarationAt && declarationAt.getTime() <= now.getTime()
            ? "Declared"
            : "Scheduled";
      }

      return {
        quizId: quiz._id,
        title: quizLabel(quiz),
        technology: quiz.technology,
        level: quiz.level,
        totalQuestions: Array.isArray(quiz.questions) ? quiz.questions.length : 0,
        totalAttempts: stat.totalAttempts || 0,
        declaredAttempts: stat.declaredAttempts || 0,
        suspiciousAttempts: stat.suspiciousAttempts || 0,
        autoSubmittedAttempts: stat.autoSubmittedAttempts || 0,
        resultVisibilityMode: mode,
        declarationScheduledAt: declarationAt,
        declarationStatus,
        antiCheatingEnabled: settings.antiCheating.enabled,
      };
    });

    return res.json({ success: true, quizzes: data });
  } catch (err) {
    console.error("Result management error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// All submitted attempts of one quiz, with submission/violation metadata.
export const getQuizResults = async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date();

    const quiz = await Quiz.findById(id).lean();
    if (!quiz) {
      return res.status(404).json({ success: false, message: "Quiz not found" });
    }

    const results = await Result.find({ quizId: quiz._id, ...SUBMITTED_MATCH })
      .select("-questionSnapshot")
      .sort({ createdAt: -1 })
      .lean();

    const studentMap = await fetchStudentMap(results.map((result) => result.userId));

    const data = results.map((result) => {
      const student = studentMap.get(result.userId);
      const totalQuestions = result.totalQuestions || 0;
      const correct = result.correct || 0;
      const wrong = result.wrong || 0;

      return {
        _id: result._id,
        clerkID: result.userId,
        playerName: result.playerName,
        fullName:
          student?.fullName || student?.username || result.playerName || "Unknown Student",
        email: student?.email || "N/A",
        technology: result.technology,
        level: result.level,
        correct,
        wrong,
        totalQuestions,
        unanswered: Math.max(0, totalQuestions - correct - wrong),
        percentage: totalQuestions ? Math.round((correct / totalQuestions) * 100) : 0,
        timeTaken: result.timeTaken ?? 0,
        submissionType: result.submissionType || "manual",
        submissionLabel: submissionLabel(result.submissionType),
        violationCount: result.violationCount || 0,
        cheatingDetected: result.cheatingDetected === true,
        autoSubmissionReason: result.autoSubmissionReason || "",
        cheatingEvents: (result.cheatingEvents || []).map((event) => ({
          eventType: event.eventType,
          timestamp: event.timestamp,
          violationNumber: event.violationNumber,
        })),
        resultVisibilityMode: result.resultVisibilityMode || "instant",
        declarationScheduledAt: result.declarationScheduledAt || null,
        resultDeclared: result.resultDeclared === true,
        resultStatus: getResultStatus(result, now),
        createdAt: result.createdAt,
      };
    });

    const settings = resolveQuizSettings(quiz);

    return res.json({
      success: true,
      quiz: {
        _id: quiz._id,
        title: quizLabel(quiz),
        technology: quiz.technology,
        level: quiz.level,
        resultVisibilityMode: settings.resultVisibility.mode,
        declarationScheduledAt: settings.resultVisibility.declarationAt,
        antiCheatingEnabled: settings.antiCheating.enabled,
      },
      count: data.length,
      data,
    });
  } catch (err) {
    console.error("Quiz results error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Update declaration mode for a quiz. Only visibility fields are touched on
// existing attempts — scores and answers are never recalculated or duplicated.
export const setQuizResultVisibility = async (req, res) => {
  try {
    const { id } = req.params;
    const { mode, declarationAt } = req.body || {};

    if (!RESULT_VISIBILITY_MODES.includes(mode)) {
      return res.status(400).json({
        success: false,
        message: "Invalid result visibility mode",
      });
    }

    let declarationDate = null;
    if (mode === "scheduled") {
      declarationDate = declarationAt ? new Date(declarationAt) : null;
      if (!declarationDate || Number.isNaN(declarationDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "A valid declaration date/time is required for scheduled results",
        });
      }
    }

    const quiz = await Quiz.findById(id);
    if (!quiz) {
      return res.status(404).json({ success: false, message: "Quiz not found" });
    }

    const current = resolveQuizSettings(quiz);
    quiz.settings = {
      antiCheating: current.antiCheating,
      resultVisibility: { mode, declarationAt: declarationDate },
    };
    await quiz.save();

    const writeResult = await Result.updateMany(
      { quizId: quiz._id, ...SUBMITTED_MATCH },
      {
        $set: {
          resultVisibilityMode: mode,
          declarationScheduledAt: mode === "scheduled" ? declarationDate : null,
          resultDeclared: mode === "instant",
        },
      }
    );

    return res.json({
      success: true,
      message: "Result visibility updated",
      updatedAttempts: writeResult.modifiedCount ?? 0,
      mode,
      declarationScheduledAt: declarationDate,
    });
  } catch (err) {
    console.error("Set result visibility error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ========================================
// EXCEL EXPORT (ADMIN ONLY)
// ========================================

export const exportQuizResults = async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date();

    const quiz = await Quiz.findById(id).lean();
    if (!quiz) {
      return res.status(404).json({ success: false, message: "Quiz not found" });
    }

    const results = await Result.find({ quizId: quiz._id, ...SUBMITTED_MATCH })
      .select("-questionSnapshot")
      .sort({ createdAt: 1 })
      .lean();

    const studentMap = await fetchStudentMap(results.map((result) => result.userId));
    const title = quizLabel(quiz);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Tech Quiz Master";

    const sheet = workbook.addWorksheet("Results");
    sheet.columns = [
      { header: "Student Name", key: "studentName", width: 24 },
      { header: "Student Email", key: "email", width: 28 },
      { header: "Student ID", key: "clerkID", width: 28 },
      { header: "Quiz Name", key: "quiz", width: 24 },
      { header: "Score", key: "score", width: 10 },
      { header: "Total Questions", key: "totalQuestions", width: 16 },
      { header: "Percentage", key: "percentage", width: 12 },
      { header: "Correct Answers", key: "correct", width: 16 },
      { header: "Incorrect Answers", key: "wrong", width: 18 },
      { header: "Unanswered Questions", key: "unanswered", width: 20 },
      { header: "Submission Type", key: "submissionType", width: 18 },
      { header: "Violation Count", key: "violationCount", width: 16 },
      { header: "Cheating Flag", key: "cheatingFlag", width: 16 },
      { header: "Submission Date/Time", key: "submittedAt", width: 24 },
      { header: "Result Declaration Status", key: "declarationStatus", width: 26 },
    ];
    sheet.getRow(1).font = { bold: true };

    const violationRows = [];

    results.forEach((result) => {
      const student = studentMap.get(result.userId);
      const name =
        student?.fullName || student?.username || result.playerName || "Unknown Student";
      const totalQuestions = result.totalQuestions || 0;
      const correct = result.correct || 0;
      const wrong = result.wrong || 0;
      const percentage = totalQuestions ? Math.round((correct / totalQuestions) * 100) : 0;
      const status = getResultStatus(result, now);

      sheet.addRow({
        studentName: name,
        email: student?.email || "N/A",
        clerkID: result.userId,
        quiz: title,
        score: correct,
        totalQuestions,
        percentage: `${percentage}%`,
        correct,
        wrong,
        unanswered: Math.max(0, totalQuestions - correct - wrong),
        submissionType: submissionLabel(result.submissionType),
        violationCount: result.violationCount || 0,
        cheatingFlag: result.cheatingDetected === true ? "Suspicious Activity" : "Normal",
        submittedAt: result.createdAt
          ? new Date(result.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
          : "",
        declarationStatus: declarationStatusLabel(status),
      });

      if (Array.isArray(result.cheatingEvents) && result.cheatingEvents.length) {
        const reason = result.autoSubmissionReason || "N/A";
        result.cheatingEvents.forEach((event) => {
          violationRows.push({
            student: name,
            quiz: title,
            eventType: event.eventType,
            violationNumber: event.violationNumber,
            timestamp: event.timestamp
              ? new Date(event.timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
              : "",
            reason,
          });
        });
      }
    });

    if (violationRows.length) {
      const violationSheet = workbook.addWorksheet("Violation Logs");
      violationSheet.columns = [
        { header: "Student", key: "student", width: 24 },
        { header: "Quiz", key: "quiz", width: 24 },
        { header: "Event Type", key: "eventType", width: 18 },
        { header: "Violation Number", key: "violationNumber", width: 18 },
        { header: "Event Timestamp", key: "timestamp", width: 24 },
        { header: "Auto-Submission Reason", key: "reason", width: 32 },
      ];
      violationSheet.getRow(1).font = { bold: true };
      violationRows.forEach((row) => violationSheet.addRow(row));
    }

    const safeName = `${quiz.technology || "quiz"}-${quiz.level || ""}`
      .replace(/[^a-z0-9-_]+/gi, "_")
      .replace(/^_+|_+$/g, "");

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeName || "quiz"}-results.xlsx"`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("Export quiz results error:", err);
    if (res.headersSent) return res.end();
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
