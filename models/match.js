import mongoose from "mongoose";

const matchSchema = new mongoose.Schema(
  {
    users: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    matchedAt: {
      type: Date,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    matchType: {
      type: String,
      enum: ["swipe", "regular_like", "super_like"],
      default: "swipe"
    },
  },
  { timestamps: true }
);

matchSchema.pre('save', function(next) {
  if (!this.users || this.users.length !== 2) {
    return next(new Error('Match must have exactly 2 users'));
  }

  if (this.users[0].toString() === this.users[1].toString()) {
    return next(new Error('Cannot match user with themselves'));
  }

  this.users.sort((a, b) => a.toString().localeCompare(b.toString()));
  next();
});

matchSchema.index({ 'users.0': 1, 'users.1': 1 }, { unique: true });

const Match = mongoose.model("Match", matchSchema);

export default Match;