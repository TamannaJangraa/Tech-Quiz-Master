import express from "express";
import {
  clerkWebhook,
  updateActivity,
  registerStudent,
  getMyProfile,
} from "../controllers/userController.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.post("/webhook", clerkWebhook);
router.get("/me", protect, getMyProfile);
router.post("/activity", protect, updateActivity);
router.post("/register", protect, registerStudent);

export default router;
