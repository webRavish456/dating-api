import mongoose from 'mongoose';

const supportTicketSchema = new mongoose.Schema({
  ticketNumber: {
    type: String,
    unique: true,
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  category: {
    type: String,
    enum: ['technical', 'billing', 'account', 'feature_request', 'bug_report', 'general', 'safety', 'other'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['open', 'in_progress', 'waiting_for_user', 'overdue', 'resolved', 'closed'],
    default: 'open'
  },
  submittedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  tags: [{
    type: String,
    trim: true
  }],
  attachments: [{
    filename: String,
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  resolution: {
    type: String,
    trim: true,
    maxlength: 1000
  },
  resolvedAt: Date,
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  satisfactionRating: {
    type: Number,
    min: 1,
    max: 5
  },
  feedback: {
    type: String,
    trim: true,
    maxlength: 500
  },
  metadata: {
    userAgent: String,
    ipAddress: String,
    deviceInfo: String,
    appVersion: String
  },
  isArchived: {
    type: Boolean,
    default: false
  },
  lastActivity: {
    type: Date,
    default: Date.now
  },
  replyCount: {
    type: Number,
    default: 0
  }
}, { 
  timestamps: true,
  toObject: { virtuals: true },
  toJSON: { virtuals: true }
});

supportTicketSchema.index({ status: 1, priority: 1, createdAt: -1 });
supportTicketSchema.index({ submittedBy: 1, createdAt: -1 });
supportTicketSchema.index({ assignedTo: 1, status: 1 });
supportTicketSchema.index({ category: 1, status: 1 });
supportTicketSchema.index({ isArchived: 1, updatedAt: -1 });

supportTicketSchema.pre('save', async function(next) {
  if (this.isNew) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('SupportTicket').countDocuments({
      createdAt: { $gte: new Date(year, 0, 1) }
    });
    this.ticketNumber = `TICKET-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  this.lastActivity = new Date();

  // Set status to 'overdue' if overdue and not resolved or closed
  if (this.status !== 'resolved' && this.status !== 'closed') {
    const now = new Date();
    const created = this.createdAt;
    const daysDiff = (now - created) / (1000 * 60 * 60 * 24);
    const maxDays = {
      'urgent': 1,
      'high': 3,
      'medium': 7,
      'low': 14
    };
    if (daysDiff > maxDays[this.priority]) {
      this.status = 'overdue';
    }
  }

  next();
});

supportTicketSchema.virtual('isOverdue').get(function() {
  if (this.status === 'resolved' || this.status === 'closed') return false;

  const now = new Date();
  const created = this.createdAt;
  const daysDiff = (now - created) / (1000 * 60 * 60 * 24);

  const maxDays = {
    'urgent': 1,
    'high': 3,
    'medium': 7,
    'low': 14
  };

  return daysDiff > maxDays[this.priority];
});

supportTicketSchema.methods.getResponseTime = function() {
  if (!this.assignedTo || this.status === 'open') return null;

  const firstReply = this.updatedAt;
  return firstReply - this.createdAt;
};

const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);

export default SupportTicket;