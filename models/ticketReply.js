import mongoose from 'mongoose';

const ticketReplySchema = new mongoose.Schema({
  ticket: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SupportTicket',
    required: true
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  authorType: {
    type: String,
    enum: ['user', 'admin', 'staff'],
    required: true
  },
  message: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  messageType: {
    type: String,
    enum: ['text', 'system'],
    default: 'text'
  },
  attachments: [{
    filename: String,
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isInternal: {
    type: Boolean,
    default: false
  },
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: Date,
  readBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  metadata: {
    ipAddress: String,
    userAgent: String,
    sentVia: {
      type: String,
      enum: ['in_app', 'email', 'api'],
      default: 'in_app'
    }
  }
}, { timestamps: true });

ticketReplySchema.index({ ticket: 1, createdAt: 1 });
ticketReplySchema.index({ author: 1, createdAt: -1 });
ticketReplySchema.index({ isInternal: 1 });

ticketReplySchema.pre('save', async function(next) {
  if (this.isNew) {
    await mongoose.model('SupportTicket').findByIdAndUpdate(
      this.ticket,
      {
        $inc: { replyCount: 1 },
        lastActivity: new Date()
      }
    );
  }
  next();
});

ticketReplySchema.virtual('authorDisplayName').get(async function() {
  const author = await mongoose.model('User').findById(this.author).select('name email');
  return author ? author.name || author.email : 'Unknown User';
});

const TicketReply = mongoose.model('TicketReply', ticketReplySchema);

export default TicketReply;