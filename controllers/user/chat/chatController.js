import Conversation from "../../../models/conversation.js";
import Message from "../../../models/message.js";
import UserModel from "../../../models/user.js";
import Match from "../../../models/match.js";
import Block from "../../../models/block.js";
import mongoose from "mongoose"; 

let getIO = null;
export const setIOGetter = (ioGetter) => {
  getIO = ioGetter;
};

const areMatched = async (userId1, userId2) => {
  const match = await Match.findOne({
    users: { $all: [userId1, userId2] },
    isActive: true,
  });
  return !!match;
};

export const getConversations = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;

    const blockedUsers = await Block.find({
      $or: [
        { blocker: userId },
        { blocked: userId }
      ]
    }).select('blocker blocked');

    const blockedUserIds = new Set();
    blockedUsers.forEach(block => {
      if (block.blocker.toString() === userId) {
        blockedUserIds.add(block.blocked.toString());
      } else {
        blockedUserIds.add(block.blocker.toString());
      }
    });

    const conversations = await Conversation.find({
      participants: userId,
      isActive: true
    })
    .populate('participants', 'name profileImage pictures')
    .populate('lastMessage')
    .sort({ lastMessageTime: -1 });

    // Filter out blocked conversation partners and build a lightweight response including other user's lastRead
    const filtered = conversations
      .map(conversation => {
        const otherParticipant = conversation.participants.find(p => p._id.toString() !== userId);
        if (!otherParticipant) return null;

        if (blockedUserIds.has(otherParticipant._id.toString())) return null;

        // find lastRead entry for the other participant
        let otherLastRead = null;
        if (conversation.lastRead && Array.isArray(conversation.lastRead)) {
          const lr = conversation.lastRead.find(entry => entry.userId && entry.userId.toString() === otherParticipant._id.toString());
          if (lr) {
            otherLastRead = {
              userId: lr.userId.toString(),
              lastMessageId: lr.lastMessage ? lr.lastMessage.toString() : null,
              readAt: lr.readAt
            };
          }
        }

        return {
          _id: conversation._id,
          participants: conversation.participants,
          lastMessage: conversation.lastMessage,
          lastMessageTime: conversation.lastMessageTime,
          isActive: conversation.isActive,
          lastRead: otherLastRead
        };
      })
      .filter(Boolean);

    res.status(200).json({
      status: true,
      conversations: filtered
    });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({
      status: false,
      message: 'Error fetching conversations'
    });
  }
};

export const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user.userId || req.user.id;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ status: false, message: "Invalid conversation ID" });
    }

    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        status: false,
        message: "Conversation not found",
      });
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId
    );

    if (!isParticipant) {
      return res.status(403).json({
        status: false,
        message: "You are not part of this conversation",
      });
    }

    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== userId
    );

    const isMatched = await areMatched(userId, otherUserId.toString());
    if (!isMatched) {
      return res.status(403).json({
        status: false,
        message: "You can only view messages with matched users",
      });
    }

    const messages = await Message.find({ conversation: conversationId })
      .populate('sender', 'name profileImage pictures')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    res.status(200).json({
      status: true,
      messages: messages.reverse()
    });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({
      status: false,
      message: 'Error fetching messages'
    });
  }
};

export const sendMessage = async (req, res) => {
  try {
    const { receiverId, content, messageType = 'text' } = req.body;
    const senderId = req.user.userId || req.user.id;

    if (!receiverId) {
      return res.status(400).json({ status: false, message: "Receiver ID is required" });
    }

    if (!mongoose.Types.ObjectId.isValid(receiverId)) {
      return res.status(400).json({ status: false, message: "Invalid receiver ID" });
    }

    // require text content for chat messages (file uploads are not supported for chat)
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({ status: false, message: "Content is required" });
    }

    if (content.length > 2000) {
      return res.status(400).json({ status: false, message: "Message content too long (max 2000 characters)" });
    }

    const blockExists = await Block.findOne({
      $or: [
        { blocker: senderId, blocked: receiverId },
        { blocker: receiverId, blocked: senderId }
      ]
    });

    if (blockExists) {
      return res.status(403).json({
        status: false,
        message: "You cannot send messages to this user due to a block",
      });
    }

    const isMatched = await areMatched(senderId, receiverId);
    if (!isMatched) {
      return res.status(403).json({
        status: false,
        message: "You can only chat with matched users. Swipe right to connect!",
      });
    }

    const participantsCondition = { participants: { $all: [senderId, receiverId] }, isActive: true };
    let conversation = await Conversation.findOne(participantsCondition);
    if (!conversation) {
      conversation = new Conversation({ participants: [senderId, receiverId] });
      await conversation.save();
    }

    const now = new Date();
    const message = new Message({
      conversation: conversation._id,
      sender: senderId,
      content: content.trim(),
      messageType: messageType,
      createdAt: now
    });
    // Don't await save yet – fast path: emit first, then persist in background

    const payload = {
      conversationId: conversation._id,
      message: {
        _id: message._id,
        conversation: conversation._id,
        sender: senderId,
        content: message.content,
        messageType: message.messageType,
        createdAt: now,
        delivered: false,
        isRead: false
      },
      sender: senderId,
      timestamp: now
    };

    // Emit via WebSocket immediately so receiver gets message in <100ms
    if (getIO) {
      const io = getIO();
      io.to(receiverId.toString()).volatile.emit('newMessage', payload);
      io.to(conversation._id.toString()).volatile.emit('newMessage', payload);
    }

    // Return fast to sender – no wait for DB
    res.status(201).json({
      status: true,
      message: payload.message
    });

    // Persist in background (non-blocking)
    (async () => {
      try {
        message.createdAt = now;
        await message.save();
        conversation.lastMessage = message._id;
        conversation.lastMessageTime = message.createdAt;
        await conversation.save();
        if (getIO) {
          const populated = await Message.findById(message._id).populate('sender', 'name profileImage pictures');
          if (populated) {
            const io = getIO();
            io.to(receiverId.toString()).emit('newMessageUpdate', { conversationId: conversation._id, message: populated });
            io.to(conversation._id.toString()).emit('newMessageUpdate', { conversationId: conversation._id, message: populated });
          }
        }
      } catch (err) {
        console.error('Error persisting message (background):', err.message);
      }
    })();
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({
      status: false,
      message: 'Error sending message'
    });
  }
};

export const markMessagesAsRead = async (req, res) => {
  try {
    const { conversationId } = req.body;
    const userId = req.user.userId || req.user.id;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ status: false, message: "Invalid conversation ID" });
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ status: false, message: "Conversation not found" });
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId
    );

    if (!isParticipant) {
      return res.status(403).json({ status: false, message: "You are not part of this conversation" });
    }

    const now = new Date();

    const updateResult = await Message.updateMany(
      { conversation: conversationId, sender: { $ne: userId }, isRead: false },
      { isRead: true, readAt: now }
    );

    // fetch updated message ids
    const updatedMessages = await Message.find({ conversation: conversationId, sender: { $ne: userId }, readAt: now }).select('_id');
    const updatedIds = updatedMessages.map(m => m._id.toString());

    if (getIO && updatedIds.length > 0) {
      const io = getIO();
      io.to(conversationId.toString()).emit('messageRead', { conversationId, messageIds: updatedIds, userId, readAt: now });
    }

    res.status(200).json({
      status: true,
      message: 'Messages marked as read',
      messageIds: updatedIds
    });
  } catch (error) {
    console.error('Error marking messages as read:', error);
    res.status(500).json({
      status: false,
      message: 'Error marking messages as read'
    });
  }
};

export const markMessagesAsDelivered = async (req, res) => {
  try {
    const { messageIds } = req.body;
    const userId = req.user.userId || req.user.id;

    if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) {
      return res.status(400).json({ status: false, message: 'messageIds (array) is required' });
    }

    const validIds = messageIds.filter(id => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return res.status(400).json({ status: false, message: 'No valid message IDs provided' });
    }

    const now = new Date();

    // Only allow recipient (i.e., not the sender) to mark as delivered
    const messages = await Message.find({ _id: { $in: validIds } });

    const toUpdate = messages.filter(m => m.sender.toString() !== userId && !m.delivered).map(m => m._id);

    if (toUpdate.length === 0) {
      return res.status(200).json({ status: true, message: 'No messages to mark as delivered' });
    }

    await Message.updateMany({ _id: { $in: toUpdate } }, { delivered: true, deliveredAt: now });

    if (getIO) {
      const io = getIO();
      // find conversation ids affected
      const convIds = [...new Set(messages.filter(m => toUpdate.includes(m._id)).map(m => m.conversation.toString()))];
      convIds.forEach(convId => {
        io.to(convId).emit('messageDelivered', { conversationId: convId, messageIds: toUpdate.map(id=>id.toString()), deliveredBy: userId, deliveredAt: now });
      });
    }

    res.status(200).json({ status: true, message: 'Messages marked as delivered', messageIds: toUpdate });
  } catch (error) {
    console.error('Error marking messages as delivered:', error);
    res.status(500).json({ status: false, message: 'Error marking messages as delivered' });
  }
};

export const checkChatEligibility = async (req, res) => {
  try {
    const authUserId = req.user.userId || req.user.id;
    const { otherUserId } = req.query;

    if (!otherUserId) {
      return res.status(400).json({
        status: false,
        message: "Other user ID is required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(otherUserId)) {
      return res.status(400).json({ status: false, message: "Invalid other user ID" });
    }

    const blockExists = await Block.findOne({
      $or: [
        { blocker: authUserId, blocked: otherUserId },
        { blocker: otherUserId, blocked: authUserId }
      ]
    });

    if (blockExists) {
      return res.status(200).json({
        status: false,
        canChat: false,
        message: "You cannot chat with this user due to a block",
      });
    }

    const isMatched = await areMatched(authUserId, otherUserId);

    if (!isMatched) {
      return res.status(200).json({
        status: false,
        canChat: false,
        message: "You need to match with this user to chat. Swipe right!",
      });
    }

    return res.status(200).json({
      status: true,
      canChat: true,
      message: "You can chat with this user",
    });
  } catch (error) {
    console.error('Error checking chat eligibility:', error);
    res.status(500).json({
      status: false,
      message: 'Error checking chat eligibility'
    });
  }
};