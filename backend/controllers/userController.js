import User from "../model/user.js";
import Quiz from "../model/Quiz.js";
import Result from "../model/Result.js";
import { getAuth } from "@clerk/express";
import { Webhook } from "svix";
import { syncUserFromClerk } from "../middleware/auth.js";

const ACTIVE_USER_WINDOW_MS = 5 * 60 * 1000;

export const getActiveUsersFilter = (now = new Date()) => ({
  isLoggedIn: true,
  status: { $ne: "Inactive" },
  lastActiveDate: {
    $gte: new Date(now.getTime() - ACTIVE_USER_WINDOW_MS),
  },
});

export const getInactiveStudentsFilter = (now = new Date()) => ({
  role: { $ne: "admin" },
  $nor: [getActiveUsersFilter(now)],
});

// ========================================
// ADMIN DASHBOARD STATS
// ========================================

export const getStats = async (req, res) => {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // =========================
    // USERS
    // =========================

    const totalUsers = await User.countDocuments();

    const statsNow = new Date();
    const activeUsers = await User.countDocuments(
      getActiveUsersFilter(statsNow)
    );

    const inactiveUsers = await User.countDocuments(
      getInactiveStudentsFilter(statsNow)
    );

    const pendingUsers = await User.countDocuments({
      eligibilityStatus: "pending",
    });

    // =========================
    // TOTAL QUESTIONS
    // =========================

    const questionStats = await Quiz.aggregate([
      {
        $project: {
          questionCount: {
            $size: {
              $ifNull: ["$questions", []],
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          totalQuestions: {
            $sum: "$questionCount",
          },
        },
      },
    ]);

    const totalQuestions =
      questionStats.length > 0
        ? questionStats[0].totalQuestions
        : 0;

    // =========================
    // QUIZ STATISTICS
    // =========================

    // Old results without status are also treated as submitted
    const submittedQuizzes = await Result.countDocuments({
      $or: [
        { status: "submitted" },
        { status: { $exists: false } },
      ],
    });

    // Only explicitly pending attempts
    const pendingQuizzes = await Result.countDocuments({
      status: "pending",
    });

    // =========================
    // ACTIVITY
    // =========================

    const activityPercentage =
      totalUsers > 0
        ? ((activeUsers / totalUsers) * 100).toFixed(1)
        : "0.0";

    // =========================
    // RESPONSE
    // =========================

    return res.json({
      success: true,

      totalUsers,
      activeUsers,
      inactiveUsers,
      pendingUsers,

      totalQuestions,

      submittedQuizzes,
      pendingQuizzes,

      activityPercentage,
    });

  } catch (err) {
    console.error("Admin stats error:", err);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};


// ========================================
// DASHBOARD DETAILS
// ========================================

export const getDashboardDetails = async (req, res) => {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const { type } = req.query;

    // =====================================================
    // TOTAL USERS
    // =====================================================

    if (type === "totalUsers") {
      const users = await User.find({})
        .sort({ createdAt: -1 })
        .lean();

      const missingNames = users
        .filter((user) => !user.fullName && !user.username)
        .map((user) => user.clerkID)
        .filter(Boolean);
      const attemptNames = missingNames.length
        ? await Result.aggregate([
            { $match: { userId: { $in: missingNames } } },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: "$userId",
                playerName: { $first: "$playerName" },
              },
            },
          ])
        : [];
      const attemptNameByUserId = new Map(
        attemptNames.map((attempt) => [attempt._id, attempt.playerName])
      );

      const data = users.map((user) => ({
        _id: user._id,

        clerkID: user.clerkID,

        fullName:
          user.fullName ||
          user.username ||
          attemptNameByUserId.get(user.clerkID) ||
          "N/A",

        email: user.email || "N/A",

        username: user.username || "",

        profileImageUrl: user.profileImageUrl || "",

        role: user.role || "student",

        eligibilityStatus:
          user.eligibilityStatus || "pending",

        status: user.status || "Active",

        isLoggedIn:
          user.isLoggedIn === true,

        lastActiveDate:
          user.lastActiveDate || null,
      }));

      return res.json({
        success: true,
        title: "All Users",
        count: data.length,
        data,
      });
    }


    // =====================================================
    // ACTIVE / LOGGED-IN USERS
    // =====================================================

    if (type === "activeUsers") {
      const users = await User.find(getActiveUsersFilter())
        .sort({ lastActiveDate: -1 })
        .lean();

      const data = users.map((user) => ({
        _id: user._id,

        fullName: user.fullName || "N/A",

        email: user.email || "N/A",

        role: user.role || "student",

        eligibilityStatus:
          user.eligibilityStatus || "pending",

        status: user.status || "Active",

        isLoggedIn:
          user.isLoggedIn === true,

        lastActiveDate:
          user.lastActiveDate || null,
      }));

      return res.json({
        success: true,
        title: "Logged In Users",
        count: data.length,
        data,
      });
    }


    // =====================================================
    // INACTIVE USERS
    // =====================================================

    if (type === "inactiveUsers") {
      const users = await User.find(getInactiveStudentsFilter())
        .sort({ lastActiveDate: -1 })
        .lean();

      const data = users.map((user) => ({
        _id: user._id,

        fullName: user.fullName || "N/A",

        email: user.email || "N/A",

        role: user.role || "student",

        eligibilityStatus:
          user.eligibilityStatus || "pending",

        status: user.status || "Active",

        isLoggedIn:
          user.isLoggedIn === true,

        lastActiveDate:
          user.lastActiveDate || null,
      }));

      return res.json({
        success: true,
        title: "Inactive Students",
        count: data.length,
        data,
      });
    }


    // =====================================================
    // TOTAL QUESTIONS
    // =====================================================

    if (type === "totalQuestions") {
      const quizzes = await Quiz.find({})
        .sort({ createdAt: -1 })
        .lean();

      const data = quizzes.map((quiz) => ({
        _id: quiz._id,

        technology:
          quiz.technology || "N/A",

        level:
          quiz.level || "N/A",

        questionCount:
          Array.isArray(quiz.questions)
            ? quiz.questions.length
            : 0,

        createdAt:
          quiz.createdAt || null,
      }));

      return res.json({
        success: true,
        title: "Quiz Question Details",
        count: data.reduce(
          (total, quiz) => total + quiz.questionCount,
          0
        ),
        data,
      });
    }


    // =====================================================
    // SUBMITTED QUIZZES
    // =====================================================

    if (type === "submittedQuizzes") {
      const results = await Result.aggregate([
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

        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "clerkID",
            as: "student",
          },
        },

        {
          $unwind: {
            path: "$student",
            preserveNullAndEmptyArrays: true,
          },
        },

        {
          $sort: {
            createdAt: -1,
          },
        },
      ]);

      const data = results.map((result) => ({
        _id: result._id,

        fullName:
          result.student?.fullName ||
          result.student?.username ||
          result.playerName ||
          "Unknown Student",

        email:
          result.student?.email ||
          "N/A",

        technology:
          result.technology ||
          "N/A",

        level:
          result.level ||
          "N/A",

        correct:
          result.correct ?? 0,

        wrong:
          result.wrong ?? 0,

        totalQuestions:
          result.totalQuestions ?? 0,

        timeTaken:
          result.timeTaken ?? 0,

        createdAt:
          result.createdAt || null,

        submissionType:
          result.submissionType || "manual",

        violationCount:
          result.violationCount || 0,

        cheatingDetected:
          result.cheatingDetected === true,

        autoSubmissionReason:
          result.autoSubmissionReason || "",

        cheatingEvents:
          Array.isArray(result.cheatingEvents)
            ? result.cheatingEvents.map((event) => ({
                eventType: event.eventType,
                timestamp: event.timestamp,
                violationNumber: event.violationNumber,
              }))
            : [],

        resultVisibilityMode:
          result.resultVisibilityMode || "instant",

        declarationScheduledAt:
          result.declarationScheduledAt || null,

        resultDeclared:
          result.resultDeclared === true,

        status: "submitted",
      }));

      return res.json({
        success: true,
        title: "Submitted Quizzes",
        count: data.length,
        data,
      });
    }


    // =====================================================
    // PENDING QUIZZES
    // =====================================================

    if (type === "pendingQuizzes") {
      const results = await Result.aggregate([
        {
          $match: {
            status: "pending",
          },
        },

        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "clerkID",
            as: "student",
          },
        },

        {
          $unwind: {
            path: "$student",
            preserveNullAndEmptyArrays: true,
          },
        },

        {
          $sort: {
            createdAt: -1,
          },
        },
      ]);

      const data = results.map((result) => ({
        _id: result._id,

        fullName:
          result.student?.fullName ||
          result.student?.username ||
          result.playerName ||
          "Unknown Student",

        email:
          result.student?.email ||
          "N/A",

        technology:
          result.technology ||
          "N/A",

        level:
          result.level ||
          "N/A",

        totalQuestions:
          result.totalQuestions ?? 0,

        createdAt:
          result.createdAt || null,

        status: "pending",
      }));

      return res.json({
        success: true,
        title: "Pending Quizzes",
        count: data.length,
        data,
      });
    }


    // =====================================================
    // INVALID TYPE
    // =====================================================

    return res.status(400).json({
      success: false,
      message: "Invalid details type",
    });

  } catch (err) {
    console.error(
      "Dashboard details error:",
      err
    );

    return res.status(500).json({
      success: false,
      message:
        err.message ||
        "Failed to load dashboard details",
    });
  }
};


// ========================================
// UPDATE USER ACTIVITY
// ========================================

export const updateActivity = async (req, res) => {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    await User.findOneAndUpdate(
      { clerkID: userId, status: { $ne: "Inactive" } },
      {
        isLoggedIn: true,
        lastActiveDate: new Date(),
      }
    );

    return res.json({
      success: true,
      message: "Activity updated",
    });

  } catch (err) {
    console.error(
      "Activity update error:",
      err
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update activity",
    });
  }
};


// ========================================
// REGISTER STUDENT
// ========================================

export const registerStudent = async (req, res) => {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const { fullName, mobileNumber } = req.body;

    if (
      typeof fullName !== "string" ||
      !fullName.trim() ||
      typeof mobileNumber !== "string" ||
      !mobileNumber.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Full Name and Mobile Number are required",
      });
    }

    if (
      mobileNumber.replace(/\D/g, "").length < 10
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please enter a valid 10-digit mobile number",
      });
    }

    const user = await syncUserFromClerk(userId);
    if (!user) {
      return res.status(503).json({
        success: false,
        message: "Unable to verify your account details. Please retry.",
      });
    }

    if (!user.email) {
      return res.status(400).json({
        success: false,
        message: "Add an email address to your Clerk account before registering.",
      });
    }

    const result = await User.findOneAndUpdate(
      { clerkID: userId },
      {
        $set: {
          fullName: fullName.trim(),
          mobileNumber,
          eligibilityStatus: "pending",
        },
      },
      { new: true, runValidators: true }
    );

    return res.json({
      success: true,
      message:
        "Registration completed successfully",
      result,
    });

  } catch (err) {
    console.error(
      "Registration error:",
      err
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to complete registration",
    });
  }
};


// ========================================
// GET CURRENT USER PROFILE
// ========================================

export const getMyProfile = async (req, res) => {
  try {
    const { userId } = getAuth(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // Refresh the existing local profile too, so Clerk changes and legacy
    // rows missing identity fields are repaired on the next authenticated read.
    const user = await syncUserFromClerk(userId);
    if (!user) {
      return res.status(503).json({
        success: false,
        message: "Unable to load the authenticated user profile. Please retry.",
      });
    }

    // A student is "registered" once they have submitted the registration
    // form, which is the only place a mobile number is stored.
    const registered = Boolean(
      user &&
        user.mobileNumber &&
        String(user.mobileNumber).trim()
    );

    return res.json({
      success: true,
      registered,
      profile: user
        ? {
            fullName: user.fullName || "",
            email: user.email || "",
            username: user.username || "",
            profileImageUrl: user.profileImageUrl || "",
            mobileNumber: user.mobileNumber || "",
            role: user.role || "student",
            eligibilityStatus:
              user.eligibilityStatus || "pending",
          }
        : null,
    });
  } catch (err) {
    console.error("Get profile error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to load profile",
    });
  }
};


// ========================================
// CLERK WEBHOOK
// ========================================

export const clerkWebhook = async (req, res) => {
  try {
    const signingSecret = process.env.CLERK_WEBHOOK_SECRET;
    if (!signingSecret) {
      console.error("[Webhook] CLERK_WEBHOOK_SECRET is not configured.");
      return res.status(503).json({
        success: false,
        message: "Webhook verification is not configured.",
      });
    }

    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Webhook body was not received in raw format.",
      });
    }

    const svixHeaders = {
      "svix-id": req.get("svix-id"),
      "svix-timestamp": req.get("svix-timestamp"),
      "svix-signature": req.get("svix-signature"),
    };

    let event;
    try {
      const webhook = new Webhook(signingSecret);
      event = webhook.verify(req.body.toString("utf8"), svixHeaders);
    } catch (verificationError) {
      console.warn("[Webhook] Rejected request: invalid signature or payload.");
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature.",
      });
    }

    if (!event || typeof event.type !== "string" || !event.data) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook event payload.",
      });
      
    }

    if (event.type === "user.created" || event.type === "user.updated") {
      const {
        id,
        email_addresses = [],
        first_name,
        last_name,
        username,
        image_url,
      } = event.data;
      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Webhook user ID is missing.",
        });
      }

      const primaryEmailRecord = email_addresses.find(
        (email) => email.id === event.data.primary_email_address_id
      ) || email_addresses[0];
      const primaryEmail = primaryEmailRecord?.email_address || "";
      const fullName = `${first_name || ""} ${last_name || ""}`.trim();
      const profileUpdates = { clerkID: id };
      if (primaryEmail) profileUpdates.email = primaryEmail;
      if (fullName) profileUpdates.fullName = fullName;
      if (username) profileUpdates.username = username;
      if (image_url) profileUpdates.profileImageUrl = image_url;

      await User.findOneAndUpdate(
        { clerkID: id },
        {
          $set: profileUpdates,
          $setOnInsert: {
            role: "student",
            isLoggedIn: false,
            lastActiveDate: new Date(),
            eligibilityStatus: "pending",
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      console.log(`[Webhook] Verified ${event.type} event processed for user ${id}.`);
    } else if (event.type === "session.created") {
      const { user_id: userId } = event.data;
      if (!userId) {
        return res.status(400).json({
          success: false,
          message: "Webhook session user ID is missing.",
        });
      }

      await User.updateOne(
        { clerkID: userId, status: { $ne: "Inactive" } },
        {
          $set: {
            isLoggedIn: true,
            lastActiveDate: new Date(),
          },
        }
      );
    } else if (
      event.type === "session.ended" ||
      event.type === "session.removed"
    ) {
      const { user_id: userId } = event.data;
      if (!userId) {
        return res.status(400).json({
          success: false,
          message: "Webhook session user ID is missing.",
        });
      }

      await User.updateOne(
        { clerkID: userId },
        { $set: { isLoggedIn: false } }
      );
    } else if (event.type === "user.deleted") {
      const { id } = event.data;
      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Webhook user ID is missing.",
        });
      }

      // Remove only the record matching this Clerk ID. findOneAndDelete is
      // atomic and idempotent: if the record is already gone it simply
      // resolves to null, so repeated events never error out. Admin accounts
      // are explicitly excluded so our admin is never auto-removed.
      const deletedUser = await User.findOneAndDelete({
        clerkID: id,
        role: { $ne: "admin" },
      });

      if (deletedUser) {
        console.log(`[Webhook] user.deleted processed for user ${id}.`);
      } else {
        const protectedUser = await User.findOne({ clerkID: id });

        if (protectedUser?.role === "admin") {
          console.warn(
            `[Webhook] Skipped deletion of admin user ${id}.`
          );
        } else {
          console.log(
            `[Webhook] user.deleted for ${id}: no matching record (already removed).`
          );
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: "Webhook processed",
    });
  } catch (err) {
    console.error("[Webhook] Processing error:", err?.message || err);
    return res.status(500).json({
      success: false,
      message: "Webhook processing failed.",
    });
  }
};
