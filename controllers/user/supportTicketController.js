import SupportTicket from '../../models/supportTicket.js';
import TicketReply from '../../models/ticketReply.js';

export const submitSupportTicket = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      priority = 'medium',
      attachments = []
    } = req.body;

    const submittedBy = req.user._id;

    if (!title || !description || !category) {
      return res.status(400).json({
        success: false,
        message: 'Title, description, and category are required'
      });
    }

    const validCategories = ['technical', 'billing', 'account', 'feature_request', 'bug_report', 'general', 'safety', 'other'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category'
      });
    }

    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    if (!validPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid priority'
      });
    }

    // Auto-elevate priority for users with prioritySupport feature in their plan/subscription
    try {
      const userId = req.user._id;
      const purchased = await (await import('../../models/Plans/planPurchase.js')).default;
      const PlansModel = (await import('../../models/Plans/plansDetails.js')).default;

      const activeSub = await purchased.findOne({ userId, status: 'active', expiryDate: { $gt: new Date() } }).populate('planId', 'features');
      let hasPrioritySupport = false;
      if (activeSub) {
        const f = activeSub.benefits || activeSub.planId?.features || {};
        hasPrioritySupport = !!f.prioritySupport;
      } else {
        const basePlan = await PlansModel.findOne({ planName: req.user.plan });
        hasPrioritySupport = !!basePlan?.features?.prioritySupport;
      }

      if (hasPrioritySupport) {
        priority = 'high';
      }
    } catch (err) {
      console.warn('Failed to check priority support for user:', err.message);
    }

    const ticket = new SupportTicket({
      title: title.trim(),
      description: description.trim(),
      category,
      priority,
      submittedBy,
      attachments,
      metadata: {
        userAgent: req.get('User-Agent'),
        ipAddress: req.ip,
        appVersion: req.body.appVersion || 'web'
      }
    });

    await ticket.save();

    await ticket.populate('submittedBy', 'name email');

    res.status(201).json({
      success: true,
      message: 'Support ticket submitted successfully',
      data: {
        ticket,
        ticketNumber: ticket.ticketNumber
      }
    });

  } catch (error) {
    console.error('Error submitting support ticket:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to submit support ticket',
      error: error.message
    });
  }
};

// Get user's support tickets
export const getUserSupportTickets = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10, status } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    let query = { submittedBy: userId, isArchived: false };

    if (status) {
      query.status = status;
    }

    const totalTickets = await SupportTicket.countDocuments(query);

    const tickets = await SupportTicket.find(query)
      .populate('assignedTo', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const ticketsWithDetails = tickets.map(ticket => ({
      ...ticket.toObject(),
      daysOpen: Math.floor((new Date() - ticket.createdAt) / (1000 * 60 * 60 * 24)),
      hasNewReplies: ticket.lastActivity > (ticket.updatedAt || ticket.createdAt)
    }));

    const totalPages = Math.ceil(totalTickets / limitNum);

    res.status(200).json({
      success: true,
      data: {
        tickets: ticketsWithDetails,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalTickets,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });

  } catch (error) {
    console.error('Error getting user support tickets:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve support tickets',
      error: error.message
    });
  }
};

// Get single ticket details for user
export const getUserTicketDetails = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user._id;

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      submittedBy: userId,
      isArchived: false
    })
      .populate('assignedTo', 'name')
      .populate('resolvedBy', 'name');

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Support ticket not found'
      });
    }

    const replies = await TicketReply.find({
      ticket: ticketId,
      isInternal: false
    })
      .populate('author', 'name profileImages')
      .sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      data: {
        ticket: {
          ...ticket.toObject(),
          daysOpen: Math.floor((new Date() - ticket.createdAt) / (1000 * 60 * 60 * 24))
        },
        replies,
        replyCount: replies.length
      }
    });

  } catch (error) {
    console.error('Error getting user ticket details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve ticket details',
      error: error.message
    });
  }
};

// Add reply to user's ticket
export const replyToUserTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { message } = req.body;
    const userId = req.user._id;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Message is required'
      });
    }

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      submittedBy: userId,
      isArchived: false
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Support ticket not found'
      });
    }

    if (ticket.status === 'closed') {
      return res.status(400).json({
        success: false,
        message: 'Cannot reply to a closed ticket'
      });
    }

    const reply = await TicketReply.create({
      ticket: ticketId,
      author: userId,
      authorType: 'user',
      message: message.trim(),
      metadata: {
        sentVia: 'in_app',
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    if (ticket.status === 'resolved') {
      await ticket.updateOne({ status: 'waiting_for_user' });
    }

    await reply.populate('author', 'name profileImages');

    res.status(201).json({
      success: true,
      message: 'Reply sent successfully',
      data: reply
    });

  } catch (error) {
    console.error('Error replying to user ticket:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send reply',
      error: error.message
    });
  }
};

// Submit satisfaction rating and feedback
export const submitTicketFeedback = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { rating, feedback } = req.body;
    const userId = req.user._id;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be between 1 and 5'
      });
    }

    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      submittedBy: userId,
      status: { $in: ['resolved', 'closed'] }
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Resolved ticket not found'
      });
    }

    await ticket.updateOne({
      satisfactionRating: rating,
      feedback: feedback ? feedback.trim() : undefined
    });

    res.status(200).json({
      success: true,
      message: 'Feedback submitted successfully'
    });

  } catch (error) {
    console.error('Error submitting ticket feedback:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to submit feedback',
      error: error.message
    });
  }
};