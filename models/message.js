import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Conversation",
    required: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  content: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  messageType: {
    type: String,
    enum: ["text", "image", "video"],
    default: "text"
  },
  delivered: {
    type: Boolean,
    default: false
  },
  deliveredAt: Date,
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: Date
}, { timestamps: true });

const Message = mongoose.model("Message", messageSchema);

export default Message;