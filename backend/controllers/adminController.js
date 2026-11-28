import { getAuth } from "@clerk/express";
import Quiz from "../model/Quiz.js";
import User from "../model/user.js";

export const uploadQuiz = async (req, res) => {
  try {
    const { technology, level, timeLimit, questions } = req.body;

    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const techLower = technology.toLowerCase();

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
      .select("technology level timeLimit questions.question questions.options")
      .lean();

    const safeQuizzes = quizzes.map((quiz) => ({
      _id: quiz._id,
      technology: quiz.technology,
      level: quiz.level,
      timeLimit: quiz.timeLimit,
      totalQuestions: quiz.questions.length,
      questions: quiz.questions.map((question) => ({
        _id: question._id,
        question: question.question,
        options: question.options,
      })),
    }));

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

    const nextStatus = user.status === "Active" ? "Inactive" : "Active";

    user.status = nextStatus;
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