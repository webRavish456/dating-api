import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
    },
    gender: {
      type: String,
    },
    dob: {
      type: Date,
    },
    mobile: {
      type: String,
      unique: true,
      sparse: true,
      required: false,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      unique: true,
      sparse: true,
    },
    password: {
      type: String,
    },
    interestedIn: {
      type: [String],
    },
    lookingFor: {
      type: [String],
      default: [],
    },
    distancePreference: {
      type: String,
    },
    currentRelationship: {
      type: String,
    },
    height: {
      type: String,
    },
    job: {
      type: String,
    },
    education: {
      type: String,
    },
    about: {
      type: String,
      maxlength: 330,
    },
    remainingLikes: {
      type: Number,
      default: 10,
    },
    remainingSuperLikes: {
      type: Number,
      default: 1,
    },
    /** Last swipe/like action for Rewind (Undo). Cleared after rewind or new action. */
    lastSwipeAction: {
      type: new mongoose.Schema(
        {
          actionType: { type: String, enum: ["like", "superlike", "pass"], required: true },
          targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
          referenceType: { type: String, enum: ["swipe", "like"], required: true },
          referenceId: { type: mongoose.Schema.Types.ObjectId, required: true },
          createdAt: { type: Date, default: Date.now },
        },
        { _id: false }
      ),
      default: null,
    },
    hobby: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      default: "Active",
    },
    isDeactivated: {
      type: Boolean,
      default: false,
    },
    deactivatedAt: {
      type: Date,
    },
    scheduledDeletionAt: {
      type: Date,
    },
    // Ban management fields
    banType: {
      type: String,
      enum: ["none", "temporary", "permanent"],
      default: "none"
    },
    banReason: {
      type: String
    },
    banExpiresAt: {
      type: Date
    },
    bannedAt: {
      type: Date
    },
    bannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff"
    },
    plan: {
      type: String,
      default: "free",
    },
    profileImage: {
      type: String,
      default: null,
    },
    pictures: {
      type: [String],
      default: [],
    },
    // Optional boost expiration for profile visibility boosts (Date or null)
    boostUntil: {
      type: Date,
      default: null
    },
    address: {
      street: { type: String },
      city: { type: String },
      state: { type: String },
      country: { type: String },
      pincode: { type: String },
    },
    ageRange: {
      min: {
        type: Number,
        default: 18,
      },
      max: {
        type: Number,
        default: 99,
      },
    },

    buyingHistory: [
      {
        plan: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Plan", // reference to Plan model
          required: true,
        },
        boughtHistoryDate: {
          type: Date,
          default: Date.now, // automatically records purchase date
        },
      },
    ],
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);

export default User;
