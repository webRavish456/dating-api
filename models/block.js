import mongoose from "mongoose";

const blockSchema = new mongoose.Schema({
  blocker: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  blocked: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  reason: {
    type: String,
    enum: ["harassment", "spam", "inappropriate_content", "fake_profile", "offensive_behavior", "other"],
    default: "other"
  },
  blockedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Compound index to ensure a user can't block the same person twice
blockSchema.index({ blocker: 1, blocked: 1 }, { unique: true });

// Index for efficient queries
blockSchema.index({ blocker: 1 });
blockSchema.index({ blocked: 1 });

const Block = mongoose.model("Block", blockSchema);

export default Block;