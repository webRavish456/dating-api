import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema({
  participants: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }],
  lastMessage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Message"
  },
  lastMessageTime: {
    type: Date,
    default: Date.now
  },
  // lastRead keeps track of the last message read by each participant (for "Seen" semantics)
  lastRead: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    readAt: Date
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

// conversationSchema.index({ participants: 1 }, { partialFilterExpression: { isActive: true } });

const Conversation = mongoose.model("Conversation", conversationSchema);

export default Conversation;