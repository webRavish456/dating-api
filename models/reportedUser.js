import mongoose from "mongoose";

const reportedUserSchema = new mongoose.Schema({
  reporterUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  reportedUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  reason: {
    type: String,
  },
  description: {
    type: String
  },
  report_date: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ["pending", "resolved", "ignored"],
    default: "pending"
  },
  action_taken: {
    type: String,
    enum: ["none", "warned", "temporary_ban", "permanent_ban"],
    default: "none"
  },
  action_date: {
    type: Date
  },
  admin_notes: {
    type: String
  },
  number_of_reports: {
    type: Number,
    default: 0
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const ReportedUser = mongoose.model("ReportedUser", reportedUserSchema);

export default ReportedUser; 