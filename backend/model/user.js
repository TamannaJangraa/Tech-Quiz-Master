import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    clerkID: { 
      type: String, 
      required: true, 
      unique: true 
    },
    email: { 
      type: String, 
      default: "",
      set: (v) => (v ? v.toLowerCase().trim() : v),
    },
    username: {
      type: String,
      default: "",
      trim: true,
    },
    profileImageUrl: {
      type: String,
      default: "",
      trim: true,
    },
    fullName: { 
      type: String 
    },
    mobileNumber: {
      type: String,
    },
    role: { 
      type: String, 
      enum: ["student", "admin"],
      default: "student" 
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    isLoggedIn: { 
      type: Boolean, 
      default: false 
    },
    lastActiveDate: { 
      type: Date, 
      default: Date.now 
    },
    eligibilityStatus: {
      type: String,
      enum: ["approved", "pending", "rejected"],
      default: "approved",
    },
  },
  { timestamps: true }
);

export default mongoose.models.User || mongoose.model("User", userSchema);
