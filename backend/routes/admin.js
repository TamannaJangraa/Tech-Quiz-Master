import express from "express";

import {
  getStats,
  getDashboardDetails,
} from "../controllers/userController.js";

import {
  deleteQuiz,
  uploadQuiz,
  getAllQuizzes,
  getPublicQuizzes,
  updateQuiz,
  toggleUserStatus,
  promoteUserToAdmin,
  reconcileOrphanUsers,
  getResultManagement,
  getQuizResults,
  setQuizResultVisibility,
  exportQuizResults,
} from "../controllers/adminController.js";

import { generateQuiz } from "../controllers/aiController.js";

import {
  protect,
  isAdmin,
} from "../middleware/auth.js";

const router = express.Router();

// ========================================
// ADMIN ROUTES
// ========================================

router.post(
  "/upload-quiz",
  protect,
  isAdmin,
  uploadQuiz
);

router.get(
  "/stats",
  protect,
  isAdmin,
  getStats
);

router.get(
  "/details",
  protect,
  isAdmin,
  getDashboardDetails
);

router.get(
  "/quizzes",
  protect,
  isAdmin,
  getAllQuizzes
);

router.put(
  "/quiz/:id",
  protect,
  isAdmin,
  updateQuiz
);

router.delete(
  "/quiz/:id",
  protect,
  isAdmin,
  deleteQuiz
);

// ========================================
// RESULT MANAGEMENT & DECLARATION (ADMIN)
// ========================================

router.get(
  "/result-management",
  protect,
  isAdmin,
  getResultManagement
);

router.get(
  "/quiz/:id/results",
  protect,
  isAdmin,
  getQuizResults
);

router.put(
  "/quiz/:id/result-visibility",
  protect,
  isAdmin,
  setQuizResultVisibility
);

router.get(
  "/quiz/:id/export",
  protect,
  isAdmin,
  exportQuizResults
);

// ========================================
// AI QUIZ GENERATION (ADMIN)
// Saving reuses the existing /upload-quiz endpoint.
// ========================================

router.post(
  "/ai/generate",
  protect,
  isAdmin,
  generateQuiz
);

// ========================================
// USER MANAGEMENT (ADMIN)
// ========================================

router.put(
  "/user/:id/status",
  protect,
  isAdmin,
  toggleUserStatus
);

router.post(
  "/promote-admin",
  protect,
  isAdmin,
  promoteUserToAdmin
);

// ========================================
// RECONCILE ORPHAN USERS (ADMIN)
// Backfills User records for quiz attempts whose userId has no matching User.
// ========================================

router.post(
  "/reconcile-users",
  protect,
  isAdmin,
  reconcileOrphanUsers
);

// ========================================
// PUBLIC / USER QUIZ ROUTE
// ========================================

router.get(
  "/public-quizzes",
  protect,
  getPublicQuizzes
);

export default router;