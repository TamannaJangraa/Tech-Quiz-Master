import { getAuth } from "@clerk/express";
import { clerkClient } from "@clerk/clerk-sdk-node";
import User from "../model/user.js";

const ADMIN_EMAILS_RAW = process.env.ADMIN_EMAILS || "jangratamanna970@gmail.com";
const ADMIN_EMAILS = ADMIN_EMAILS_RAW.split(",").map((e) => e.trim().toLowerCase());

console.log("[Auth] Admin emails configured:", ADMIN_EMAILS);

const isAdminEmail = (email) => {
    if (!email) return false;
    return ADMIN_EMAILS.includes(email.trim().toLowerCase());
};

export const syncUserFromClerk = async (clerkUserId) => {
    const clerkUser = await clerkClient.users.getUser(clerkUserId);
    if (!clerkUser) return null;

    const primaryEmail = clerkUser.emailAddresses?.find(
        (email) => email.id === clerkUser.primaryEmailAddressId
    )?.emailAddress || clerkUser.emailAddresses?.[0]?.emailAddress || "";
    const fullName = `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim();
    const updates = {
        isLoggedIn: true,
        lastActiveDate: new Date(),
    };

    if (primaryEmail) updates.email = primaryEmail;
    if (fullName) updates.fullName = fullName;
    if (clerkUser.username) updates.username = clerkUser.username;
    if (clerkUser.imageUrl) updates.profileImageUrl = clerkUser.imageUrl;

    const update = {
        $set: updates,
        $setOnInsert: {
            clerkID: clerkUserId,
            role: isAdminEmail(primaryEmail) ? "admin" : "student",
        },
    };

    try {
        return await User.findOneAndUpdate(
            { clerkID: clerkUserId },
            update,
            {
                upsert: true,
                returnDocument: "after",
                setDefaultsOnInsert: true,
                runValidators: true,
            }
        );
    } catch (err) {
        // A simultaneous first request can win the unique clerkID insert.
        // Retry as an update so both requests converge on the same record.
        if (err?.code !== 11000) throw err;
        return User.findOneAndUpdate(
            { clerkID: clerkUserId },
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );
    }
};

export const protect = async (req, res, next) => {
    const { userId } = getAuth(req);
    if (!userId) {
        return res.status(401).json({ success: false, message: "Unauthorized: No user ID" });
    }

    // Provision before continuing so result creation can never race ahead of
    // the authenticated user's MongoDB record.
    try {
        const existing = await User.findOne({ clerkID: userId }).lean();
        if (!existing) {
            console.log(`[Auth] protect: user ${userId} not in DB, syncing from Clerk...`);
            const synced = await syncUserFromClerk(userId);
            if (!synced) {
                return res.status(503).json({
                    success: false,
                    message: "Unable to provision the authenticated user. Please retry.",
                });
            }
            console.log(`[Auth] protect: user ${userId} provisioned (email=${synced.email || "unavailable"}, role=${synced.role}).`);
        } else if (existing.status === "Inactive") {
            return res.status(403).json({
                success: false,
                message: "Your account has been deactivated.",
            });
        } else {
            await User.updateOne(
                { clerkID: userId, status: { $ne: "Inactive" } },
                {
                    $set: {
                        isLoggedIn: true,
                        lastActiveDate: new Date(),
                    },
                }
            );
        }
    } catch (err) {
        console.error("[Auth] protect: user provisioning check failed:", err?.message || err);
        return res.status(503).json({
            success: false,
            message: "Unable to provision the authenticated user. Please retry.",
        });
    }

    next();
};

export const isAdmin = async (req, res, next) => {
    try {
        const { userId } = getAuth(req);
        if (!userId) {
            console.log("[Auth] isAdmin blocked: no Clerk userId in request");
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }

        let user = await User.findOne({ clerkID: userId });

        if (!user) {
            console.log(`[Auth] isAdmin: user ${userId} not in DB, syncing from Clerk...`);
            user = await syncUserFromClerk(userId);
        }

        if (!user) {
            console.log(`[Auth] isAdmin blocked: user ${userId} sync failed`);
            return res.status(403).json({
                success: false,
                message: "Access denied. User profile not found. Please log out and log back in.",
            });
        }

        if (isAdminEmail(user.email) && user.role !== "admin") {
            console.log(`[Auth] isAdmin: promoting user ${user.email} to admin role`);
            user.role = "admin";
            await user.save();
        }

        console.log(`[Auth] isAdmin check: user=${user.email}, role=${user.role}, admin=${user.role === "admin"}`);

        if (user.role === "admin") {
            next();
        } else {
            res.status(403).json({
                success: false,
                message: `Access denied. Admins only. Your email (${user.email}) is not in the admin list.`,
            });
        }
    } catch (err) {
        console.error("isAdmin middleware error:", err);
        res.status(500).json({
            success: false,
            message: "Server Error during authorization.",
        });
    }
};

