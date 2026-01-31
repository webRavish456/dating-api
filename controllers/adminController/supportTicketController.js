import SupportTicket from '../../models/supportTicket.js';
import TicketReply from '../../models/ticketReply.js';
import User from '../../models/user.js';

export const getSupportTickets = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      priority,
      category,
      assignedTo,
      submittedBy,
      startDate,
      endDate,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    let query = { isArchived: false };

    if (status) {
      query.status = status;
    }

    if (priority) {
      query.priority = priority;
    }

    if (category) {
      query.category = category;
    }

    if (assignedTo) {
      if (assignedTo === 'unassigned') {
        query.assignedTo = { $exists: false };
      } else {
        query.assignedTo = assignedTo;
      }
    }

    if (submittedBy) {
      query.submittedBy = submittedBy;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { ticketNumber: { $regex: search, $options: 'i' } }
      ];
    }

    const totalTickets = await SupportTicket.countDocuments(query);

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const tickets = await SupportTicket.find(query)
      .populate('submittedBy', 'name email profileImages')
      .populate('assignedTo', 'name email')
      .populate('resolvedBy', 'name')
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum);

    const ticketsWithDetails = tickets.map(ticket => ({
      ...ticket.toObject(),
      isOverdue: ticket.isOverdue,
      daysOpen: Math.floor((new Date() - ticket.createdAt) / (1000 * 60 * 60 * 24))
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
        },
        filters: {
          status,
          priority,
          category,
          assignedTo,
          submittedBy,
          dateRange: startDate || endDate ? { startDate, endDate } : null,
          search
        }
      }
    });

  } catch (error) {
    console.error('Error getting support tickets:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve support tickets',
      error: error.message
    });
  }
};

// Get support ticket analytics
export const getSupportTicketAnalytics = async (req, res) => {
  try {
    const { period = '30d' } = req.query;

    const now = new Date();
    let startDate;

    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const [
      totalTickets,
      openTickets,
      resolvedTickets,
      ticketsByStatus,
      ticketsByPriority,
      ticketsByCategory,
      avgResolutionTime,
      overdueTickets
    ] = await Promise.all([
      SupportTicket.countDocuments({ createdAt: { $gte: startDate } }),
      SupportTicket.countDocuments({ status: { $in: ['open', 'in_progress', 'waiting_for_user', 'overdue'] }, createdAt: { $gte: startDate } }),
      SupportTicket.countDocuments({ status: 'resolved', createdAt: { $gte: startDate } }),
      SupportTicket.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      SupportTicket.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { _id: '$priority', count: { $sum: 1 } } }
      ]),
      SupportTicket.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { _id: '$category', count: { $sum: 1 } } }
      ]),
      SupportTicket.aggregate([
        { $match: { status: 'resolved', resolvedAt: { $exists: true }, createdAt: { $gte: startDate } } },
        { $group: { _id: null, avgTime: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } } } }
      ]),
      SupportTicket.countDocuments({ status: 'overdue', createdAt: { $gte: startDate } })
    ]);

    const avgResolutionHours = avgResolutionTime.length > 0
      ? Math.round((avgResolutionTime[0].avgTime / (1000 * 60 * 60)) * 10) / 10
      : 0;

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalTickets,
          openTickets,
          resolvedTickets,
          closedTickets: totalTickets - openTickets - resolvedTickets,
          overdueTickets,
          resolutionRate: totalTickets > 0 ? ((resolvedTickets / totalTickets) * 100).toFixed(1) : 0,
          avgResolutionTime: avgResolutionHours
        },
        ticketsByStatus: ticketsByStatus.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        ticketsByPriority: ticketsByPriority.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        ticketsByCategory: ticketsByCategory.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        period
      }
    });

  } catch (error) {
    console.error('Error getting support ticket analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve support ticket analytics',
      error: error.message
    });
  }
};

export const getTicketDetails = async (req, res) => {
  try {
    const { ticketId } = req.params;

    const ticket = await SupportTicket.findById(ticketId)
      .populate('submittedBy', 'name email profileImages isVerified')
      .populate('assignedTo', 'name email')
      .populate('resolvedBy', 'name');

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Support ticket not found'
      });
    }

    const replies = await TicketReply.find({ ticket: ticketId })
      .populate('author', 'name email profileImages')
      .sort({ createdAt: 1 });

    await TicketReply.updateMany(
      { ticket: ticketId, authorType: { $ne: 'admin' }, isRead: false },
      { isRead: true, readAt: new Date(), readBy: req.user._id }
    );

    res.status(200).json({
      success: true,
      data: {
        ticket: {
          ...ticket.toObject(),
          isOverdue: ticket.isOverdue,
          daysOpen: Math.floor((new Date() - ticket.createdAt) / (1000 * 60 * 60 * 24))
        },
        replies,
        replyCount: replies.length
      }
    });

  } catch (error) {
    console.error('Error getting ticket details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve ticket details',
      error: error.message
    });
  }
};

export const assignTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { assignedTo, priority } = req.body;

    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Support ticket not found'
      });
    }

    const updateData = {};
    if (assignedTo) {
      if (assignedTo === 'unassign') {
        updateData.$unset = { assignedTo: 1 };
      } else {
        updateData.assignedTo = assignedTo;
      }
    }

    if (priority) {
      updateData.priority = priority;
    }

    if (assignedTo && assignedTo !== 'unassign') {
      const assignee = await User.findById(assignedTo).select('name');
      if (assignee) {
        await TicketReply.create({
          ticket: ticketId,
          author: req.user._id,
          authorType: 'admin',
          message: `Ticket assigned to ${assignee.name}`,
          messageType: 'system',
          isInternal: true
        });
      }
    }

    await ticket.updateOne(updateData);

    const updatedTicket = await SupportTicket.findById(ticketId)
      .populate('assignedTo', 'name email');

    res.status(200).json({
      success: true,
      message: 'Ticket assignment updated successfully',
      data: updatedTicket
    });

  } catch (error) {
    console.error('Error assigning ticket:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to assign ticket',
      error: error.message
    });
  }
};

export const replyToTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { message, isInternal = false } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Message is required'
      });
    }

    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Support ticket not found'
      });
    }

    const reply = await TicketReply.create({
      ticket: ticketId,
      author: req.user._id,
      authorType: 'admin',
      message: message.trim(),
      isInternal,
      metadata: {
        sentVia: 'in_app',
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    if (ticket.status === 'waiting_for_user') {
      await ticket.updateOne({ status: 'in_progress' });
    }

    await reply.populate('author', 'name email profileImages');

    res.status(201).json({
      success: true,
      message: 'Reply sent successfully',
      data: reply
    });

  } catch (error) {
    console.error('Error replying to ticket:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send reply',
      error: error.message
    });
  }
};

export const updateTicketStatus = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { status, resolution, priority } = req.body;

    const ticket = await SupportTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Support ticket not found'
      });
    }

    const updateData = {};

    if (status) {
      updateData.status = status;

      if (status === 'resolved' || status === 'closed') {
        updateData.resolvedAt = new Date();
        updateData.resolvedBy = req.user._id;
      }
    }

    if (resolution) {
      updateData.resolution = resolution;
    }

    if (priority) {
      updateData.priority = priority;
    }

    await ticket.updateOne(updateData);

    if (status) {
      await TicketReply.create({
        ticket: ticketId,
        author: req.user._id,
        authorType: 'admin',
        message: `Ticket status changed to: ${status}`,
        messageType: 'system',
        isInternal: true
      });
    }

    const updatedTicket = await SupportTicket.findById(ticketId)
      .populate('resolvedBy', 'name');

    res.status(200).json({
      success: true,
      message: 'Ticket status updated successfully',
      data: updatedTicket
    });

  } catch (error) {
    console.error('Error updating ticket status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update ticket status',
      error: error.message
    });
  }
};

export const bulkUpdateTickets = async (req, res) => {
  try {
    const { ticketIds, action, data } = req.body;

    if (!ticketIds || !Array.isArray(ticketIds) || ticketIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Ticket IDs are required'
      });
    }

    let updateData = {};
    let systemMessage = '';

    switch (action) {
      case 'assign':
        if (!data.assignedTo) {
          return res.status(400).json({
            success: false,
            message: 'Assignee is required for assign action'
          });
        }
        updateData.assignedTo = data.assignedTo;
        systemMessage = `Tickets assigned to team member`;
        break;

      case 'change_status':
        if (!data.status) {
          return res.status(400).json({
            success: false,
            message: 'Status is required for status change action'
          });
        }
        updateData.status = data.status;
        if (data.status === 'resolved' || data.status === 'closed') {
          updateData.resolvedAt = new Date();
          updateData.resolvedBy = req.user._id;
        }
        systemMessage = `Ticket status changed to: ${data.status}`;
        break;

      case 'change_priority':
        if (!data.priority) {
          return res.status(400).json({
            success: false,
            message: 'Priority is required for priority change action'
          });
        }
        updateData.priority = data.priority;
        systemMessage = `Ticket priority changed to: ${data.priority}`;
        break;

      case 'archive':
        updateData.isArchived = true;
        systemMessage = 'Tickets archived';
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid action'
        });
    }

    const result = await SupportTicket.updateMany(
      { _id: { $in: ticketIds } },
      updateData
    );

    if (systemMessage) {
      const systemReplies = ticketIds.map(ticketId => ({
        ticket: ticketId,
        author: req.user._id,
        authorType: 'admin',
        message: systemMessage,
        messageType: 'system',
        isInternal: true
      }));

      await TicketReply.insertMany(systemReplies);
    }

    res.status(200).json({
      success: true,
      message: `Successfully updated ${result.modifiedCount} tickets`,
      data: {
        updatedCount: result.modifiedCount,
        action,
        ticketIds
      }
    });

  } catch (error) {
    console.error('Error bulk updating tickets:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to bulk update tickets',
      error: error.message
    });
  }
};