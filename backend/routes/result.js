import express from "express";

import {
  startQuizAttempt,
  getMyAttempt,
  createMyResult,
  getMyResults,
  getMyAnalysis,
  getLeaderboard,
} from "../controllers/resultController.js";

import { protect } from "../middleware/auth.js";

const router = express.Router();

// ========================================
// START QUIZ ATTEMPT
// ========================================

router.post(
  "/start-attempt",
  protect,
  startQuizAttempt
);

// ========================================
// RESUME QUIZ ATTEMPT (persisted shuffled order)
// ========================================

router.get(
  "/attempt/:attemptId",
  protect,
  getMyAttempt
);

// ========================================
// SUBMIT QUIZ RESULT
// ========================================

router.post(
  "/save-result",
  protect,
  createMyResult
);

// ========================================
// GET MY RESULTS
// ========================================

router.get(
  "/my-results",
  protect,
  getMyResults
);

// ========================================
// GET MY PERFORMANCE ANALYSIS
// ========================================

router.get(
  "/analysis",
  protect,
  getMyAnalysis
);

// ========================================
// GET LEADERBOARD
// ========================================

router.get(
  "/leaderboard",
  protect,
  getLeaderboard
);

export default router;