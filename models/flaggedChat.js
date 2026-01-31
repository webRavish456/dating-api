import mongoose from 'mongoose';

const flaggedChatSchema = new mongoose.Schema({
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true
  },
  reportedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reportedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  message: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  reason: {
    type: String,
    enum: ['harassment', 'spam', 'inappropriate_content', 'threats', 'hate_speech', 'other'],
    required: true
  },
  description: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['pending', 'investigating', 'resolved', 'dismissed'],
    default: 'pending'
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  adminNotes: {
    type: String,
    trim: true
  },
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  resolvedAt: Date,
  actionTaken: {
    type: String,
    enum: ['none', 'warning_sent', 'conversation_deleted', 'user_suspended', 'user_banned'],
    default: 'none'
  }
}, { timestamps: true });

// Indexes for efficient querying
flaggedChatSchema.index({ status: 1, createdAt: -1 });
flaggedChatSchema.index({ conversation: 1 });
flaggedChatSchema.index({ reportedBy: 1 });
flaggedChatSchema.index({ severity: 1 });
flaggedChatSchema.index({ status: 1, severity: 1 });

const FlaggedChat = mongoose.model('FlaggedChat', flaggedChatSchema);

export default FlaggedChat;