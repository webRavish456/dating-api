import FlaggedChat from '../../models/flaggedChat.js';
import Conversation from '../../models/conversation.js';
import Message from '../../models/message.js';
import Match from '../../models/match.js';

export const reportChat = async (req, res) => {
  try {
    const { conversationId, messageId, reportedUserId, reason, description } = req.body;
    const reportedBy = req.user._id;

    if (!conversationId || !reportedUserId || !reason) {
      return res.status(400).json({
        success: false,
        message: 'Conversation ID, reported user ID, and reason are required'
      });
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: { $in: [reportedBy, reportedUserId] },
      isActive: true
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found or you are not a participant'
      });
    }

    const match = await Match.findOne({
      users: { $all: [reportedBy, reportedUserId] },
      isActive: true
    });

    if (!match) {
      return res.status(400).json({
        success: false,
        message: 'You can only report chats with matched users'
      });
    }

    if (messageId) {
      const message = await Message.findOne({
        _id: messageId,
        conversation: conversationId,
        sender: reportedUserId
      });

      if (!message) {
        return res.status(404).json({
          success: false,
          message: 'Message not found in this conversation'
        });
      }
    }

    const existingReport = await FlaggedChat.findOne({
      conversation: conversationId,
      reportedBy: reportedBy,
      status: { $in: ['pending', 'investigating'] },
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    if (existingReport) {
      return res.status(400).json({
        success: false,
        message: 'You have already reported this conversation recently'
      });
    }

    let severity = 'medium';
    if (['threats', 'hate_speech'].includes(reason)) {
      severity = 'high';
    } else if (reason === 'harassment') {
      severity = 'high';
    }

    const flaggedChat = new FlaggedChat({
      conversation: conversationId,
      reportedBy: reportedBy,
      reportedUser: reportedUserId,
      message: messageId || null,
      reason,
      description: description || '',
      severity
    });

    await flaggedChat.save();

    res.status(201).json({
      success: true,
      message: 'Chat reported successfully. Our team will review it shortly.',
      data: {
        reportId: flaggedChat._id,
        status: flaggedChat.status,
        severity: flaggedChat.severity
      }
    });

  } catch (error) {
    console.error('Error reporting chat:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to report chat',
      error: error.message
    });
  }
};

// Get user's reported chats
export const getMyReportedChats = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10 } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const reports = await FlaggedChat.find({ reportedBy: userId })
      .populate('conversation', 'participants isActive')
      .populate('reportedUser', 'name email profileImages')
      .populate('message', 'content messageType createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const totalReports = await FlaggedChat.countDocuments({ reportedBy: userId });

    const reportsWithDetails = await Promise.all(
      reports.map(async (report) => {
        const conversation = report.conversation;
        if (conversation) {
          await conversation.populate('participants', 'name profileImages');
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
        reports: reportsWithDetails,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalReports,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      }
    });

  } catch (error) {
    console.error('Error getting reported chats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve reported chats',
      error: error.message
    });
  }
};