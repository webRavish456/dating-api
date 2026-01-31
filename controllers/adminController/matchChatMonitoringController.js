import Match from '../../models/match.js';
import Conversation from '../../models/conversation.js';
import Message from '../../models/message.js';
import FlaggedChat from '../../models/flaggedChat.js';
import User from '../../models/user.js';

export const getMatchConnections = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status = 'active',
      matchType,
      startDate,
      endDate,
      search
    } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    let matchQuery = {};

    if (status === 'active') {
      matchQuery.isActive = true;
    } else if (status === 'inactive') {
      matchQuery.isActive = false;
    }

    if (matchType) {
      matchQuery.matchType = matchType;
    }

    if (startDate || endDate) {
      matchQuery.matchedAt = {};
      if (startDate) matchQuery.matchedAt.$gte = new Date(startDate);
      if (endDate) matchQuery.matchedAt.$lte = new Date(endDate);
    }

    const totalMatches = await Match.countDocuments(matchQuery);

    let matches = await Match.find(matchQuery)
      .populate('users', 'name email profileImages isVerified lastActive')
      .populate('initiatedBy', 'name')
      .sort({ matchedAt: -1 })
      .skip(skip)
      .limit(limitNum);

    if (search) {
      matches = matches.filter(match => {
        const user1 = match.users[0];
        const user2 = match.users[1];
        const searchLower = search.toLowerCase();

        return (
          user1.name.toLowerCase().includes(searchLower) ||
          user1.email.toLowerCase().includes(searchLower) ||
          user2.name.toLowerCase().includes(searchLower) ||
          user2.email.toLowerCase().includes(searchLower)
        );
      });
    }

    const matchesWithConversations = await Promise.all(
      matches.map(async (match) => {
        const conversation = await Conversation.findOne({
          participants: { $all: match.users.map(u => u._id) },
          isActive: true
        }).populate('lastMessage');

        return {
          ...match.toObject(),
          hasConversation: !!conversation,
          conversationId: conversation?._id,
          lastMessage: conversation?.lastMessage,
          lastActivity: conversation?.lastMessageTime || match.matchedAt
        };
      })
    );

    const totalPages = Math.ceil(totalMatches / limitNum);

    res.status(200).json({
      success: true,
      data: {
        matches: matchesWithConversations,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalMatches,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        },
        filters: {
          status,
          matchType,
          dateRange: startDate || endDate ? { startDate, endDate } : null,
          search
        }
      }
    });

  } catch (error) {
    console.error('Error getting match connections:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve match connections',
      error: error.message
    });
  }
};

export const getMatchAnalytics = async (req, res) => {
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
      totalMatches,
      activeMatches,
      matchesByType,
      recentMatches
    ] = await Promise.all([
      Match.countDocuments({ matchedAt: { $gte: startDate } }),
      Match.countDocuments({ isActive: true, matchedAt: { $gte: startDate } }),
      Match.aggregate([
        { $match: { matchedAt: { $gte: startDate } } },
        { $group: { _id: '$matchType', count: { $sum: 1 } } }
      ]),
      Match.countDocuments({ matchedAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) } })
    ]);

    const conversationsWithMessages = await Conversation.countDocuments({
      isActive: true,
      lastMessageTime: { $gte: startDate }
    });

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalMatches,
          activeMatches,
          inactiveMatches: totalMatches - activeMatches,
          conversationsWithMessages,
          recentMatchesToday: recentMatches
        },
        matchesByType: matchesByType.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        period
      }
    });

  } catch (error) {
    console.error('Error getting match analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve match analytics',
      error: error.message
    });
  }
};

export const getFlaggedChats = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status = 'pending',
      severity,
      reason,
      startDate,
      endDate
    } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    let query = {};

    if (status !== 'all') {
      query.status = status;
    }

    if (severity) {
      query.severity = severity;
    }

    if (reason) {
      query.reason = reason;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const totalReports = await FlaggedChat.countDocuments(query);

    const flaggedChats = await FlaggedChat.find(query)
      .populate('conversation', 'participants isActive')
      .populate('reportedBy', 'name email')
      .populate('reportedUser', 'name email profileImages')
      .populate('message', 'content messageType createdAt')
      .populate('resolvedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const flaggedChatsWithDetails = await Promise.all(
      flaggedChats.map(async (report) => {
        const conversation = report.conversation;
        if (conversation) {
          await conversation.populate('participants', 'name email profileImages');
        }

        return {
          ...report.toObject(),
          conversation: conversation
        };
      })
    );

    const totalPages = Math.ceil(totalReports / limitNum);

    res.status(200).json({
      success: true,
      data: {
        reports: flaggedChatsWithDetails,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalReports,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        },
        filters: {
          status,
          severity,
          reason,
          dateRange: startDate || endDate ? { startDate, endDate } : null
        }
      }
    });

  } catch (error) {
    console.error('Error getting flagged chats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve flagged chats',
      error: error.message
    });
  }
};

export const getFlaggedChatAnalytics = async (req, res) => {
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
      totalReports,
      pendingReports,
      resolvedReports,
      reportsByReason,
      reportsBySeverity
    ] = await Promise.all([
      FlaggedChat.countDocuments({ createdAt: { $gte: startDate } }),
      FlaggedChat.countDocuments({ status: 'pending', createdAt: { $gte: startDate } }),
      FlaggedChat.countDocuments({ status: 'resolved', createdAt: { $gte: startDate } }),
      FlaggedChat.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { _id: '$reason', count: { $sum: 1 } } }
      ]),
      FlaggedChat.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { _id: '$severity', count: { $sum: 1 } } }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalReports,
          pendingReports,
          resolvedReports,
          resolutionRate: totalReports > 0 ? ((resolvedReports / totalReports) * 100).toFixed(1) : 0
        },
        reportsByReason: reportsByReason.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        reportsBySeverity: reportsBySeverity.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        period
      }
    });

  } catch (error) {
    console.error('Error getting flagged chat analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve flagged chat analytics',
      error: error.message
    });
  }
};

export const updateFlaggedChatStatus = async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status, adminNotes, actionTaken } = req.body;

    const report = await FlaggedChat.findById(reportId);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Flagged chat report not found'
      });
    }

    report.status = status;
    if (adminNotes) report.adminNotes = adminNotes;
    if (actionTaken) report.actionTaken = actionTaken;

    if (status === 'resolved') {
      report.resolvedBy = req.user._id;
      report.resolvedAt = new Date();
    }

    await report.save();

    await report.populate('conversation', 'participants isActive');
    await report.populate('reportedBy', 'name email');
    await report.populate('reportedUser', 'name email');
    await report.populate('resolvedBy', 'name');

    res.status(200).json({
      success: true,
      message: 'Flagged chat status updated successfully',
      data: report
    });

  } catch (error) {
    console.error('Error updating flagged chat status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update flagged chat status',
      error: error.message
    });
  }
};

export const deleteOffensiveConversation = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { reason, adminNotes } = req.body;

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found'
      });
    }

    await Message.deleteMany({ conversation: conversationId });

    conversation.isActive = false;
    await conversation.save();

    const existingReport = await FlaggedChat.findOne({
      conversation: conversationId,
      status: { $in: ['pending', 'investigating'] }
    });

    if (!existingReport) {
      await FlaggedChat.create({
        conversation: conversationId,
        reportedBy: req.user._id,
        reportedUser: conversation.participants.find(p => p.toString() !== req.user._id.toString()),
        reason: reason || 'admin_action',
        description: adminNotes || 'Conversation deleted by admin',
        status: 'resolved',
        severity: 'high',
        adminNotes: adminNotes || 'Conversation deleted for violating community guidelines',
        resolvedBy: req.user._id,
        resolvedAt: new Date(),
        actionTaken: 'conversation_deleted'
      });
    } else {
      existingReport.status = 'resolved';
      existingReport.adminNotes = adminNotes || existingReport.adminNotes;
      existingReport.resolvedBy = req.user._id;
      existingReport.resolvedAt = new Date();
      existingReport.actionTaken = 'conversation_deleted';
      await existingReport.save();
    }

    res.status(200).json({
      success: true,
      message: 'Conversation deleted successfully',
      data: {
        conversationId,
        messagesDeleted: true,
        conversationDeactivated: true
      }
    });

  } catch (error) {
    console.error('Error deleting offensive conversation:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete conversation',
      error: error.message
    });
  }
};

export const getConversationDetails = async (req, res) => {
  try {
    const { conversationId } = req.params;

    const conversation = await Conversation.findById(conversationId)
      .populate('participants', 'name email profileImages isVerified')
      .populate('lastMessage');

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found'
      });
    }

    const messages = await Message.find({ conversation: conversationId })
      .populate('sender', 'name email profileImages')
      .sort({ createdAt: 1 });

    const flaggedReports = await FlaggedChat.find({
      conversation: conversationId
    }).populate('reportedBy', 'name');

    res.status(200).json({
      success: true,
      data: {
        conversation,
        messages,
        flaggedReports,
        messageCount: messages.length,
        isActive: conversation.isActive
      }
    });

  } catch (error) {
    console.error('Error getting conversation details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve conversation details',
      error: error.message
    });
  }
};