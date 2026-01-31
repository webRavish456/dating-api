import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import http from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import connectDB from "./db/mongo-db-connect.js"
import { router as Router } from './routes/routes.js';
import userRouter from './routes/userRoutes/routes.js';
import likeRouter from './routes/likeRoutes/routes.js';
import planRouter from './routes/planRoutes/planDetails.js';
import chatRouter from './routes/chat/routes.js';
import adminRouter from './routes/admin/adminRoutes.js';
import staffRouter from './routes/staff/routes.js';
import authRouter from './routes/auth/authRoutes.js';
import swipeRouter from './routes/swipeRoutes/routes.js';
import profileRouter from './routes/user/profileRoutes.js';
import paymentRouter from './routes/paymentRoutes/routes.js';
import './utility/dailyResetService.js';
import Conversation from './models/conversation.js';
import Message from './models/message.js';
import Match from './models/match.js';
import Block from './models/block.js';
import { setIOGetter } from './controllers/user/chat/chatController.js';

const PORT = process.env.PORT || 8000;
const app = express();
const server = http.createServer(app);
const FRONTEND_URL = process.env.FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000';

const io = new Server(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true
  }
});

// Typing state auto-clear timers
// key: `${conversationId}:${userId}` -> Timeout
const typingTimers = new Map();

export { io };

const corsOptions = {
  origin: FRONTEND_URL,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(compression());
app.use(cookieParser());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

const startServer = async () => {
  try {
    await connectDB();
    setIOGetter(() => io);

    app.get("/", (req, res) => {
      res.status(200).json({ message: "Server is running fine" });
    });

    app.use("/api", Router);
    app.use("/api/auth", authRouter);
    app.use("/api/staff", staffRouter);
    app.use("/api/user", userRouter);
    app.use("/api/user", likeRouter);
    app.use("/api/user", swipeRouter);
    app.use("/api/user", chatRouter);
    app.use("/api/user", profileRouter);
    app.use("/api/payment", paymentRouter);
    app.use("/api/plan", planRouter);
    app.use("/api/admin", adminRouter);

    app.use((error, req, res, next) => {
      console.error('Global error handler:', error);

      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          status: false,
          message: 'File too large. Maximum size is 5MB.',
        });
      }
      
      if (error.name === 'MulterError') {
        return res.status(400).json({
          status: false,
          message: `File upload error: ${error.message}`,
        });
      }
      
      // Handle other errors
      return res.status(500).json({
        status: false,
        message: 'Internal server error',
        error: error.message,
      });
    });

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`\nServer running on port ${PORT}`);
      console.log(`HTTP: http://localhost:${PORT}`);
      console.log(`WebSocket: ws://localhost:${PORT}`);
      console.log(`Socket.IO ready`);
    });

    setInterval(() => {
      const socketsCount = io.engine.clientsCount;
      if (socketsCount > 0) {
        console.log(`\nActive connections: ${socketsCount}`);
      }
    }, 30000);

    io.on('connection', (socket) => {
  console.log('\nWebSocket Connected');
  console.log('Socket ID:', socket.id);
  console.log('Transport:', socket.conn.transport.name);
  const token = socket.handshake.query.token;
  let userId = null;

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      userId = decoded.userId;
      socket.userId = userId;
      console.log('User authenticated:', userId);
      console.log('User type:', decoded.type || 'user');
    } catch (error) {
      console.log('Authentication failed:', error.message);
      socket.disconnect();
      return;
    }
  } else {
    console.log('No token provided - Disconnecting');
    socket.disconnect();
    return;
  }

  socket.join(userId);
  console.log('Joined:', userId);

  socket.on('joinConversation', (conversationId) => {
    socket.join(conversationId);
    console.log(`User ${userId} joined conversation ${conversationId}`);
  });

  socket.on('sendMessage', async (data) => {
    try {
      const { conversationId, receiverId, content, messageType = 'text' } = data;

      if (!receiverId || !content) {
        socket.emit('error', { message: 'Receiver ID and content are required' });
        return;
      }

      if (!mongoose.Types.ObjectId.isValid(receiverId)) {
        socket.emit('error', { message: 'Invalid receiver ID' });
        return;
      }

      if (typeof content !== 'string' || content.length === 0) {
        socket.emit('error', { message: 'Content must be a non-empty string' });
        return;
      }

      if (content.length > 2000) {
        socket.emit('error', { message: 'Message content too long' });
        return;
      }

      const blockExists = await Block.findOne({
        $or: [
          { blocker: userId, blocked: receiverId },
          { blocker: receiverId, blocked: userId }
        ]
      });

      if (blockExists) {
        socket.emit('error', { message: 'Cannot send message due to block' });
        return;
      }

      const match = await Match.findOne({
        users: { $all: [userId, receiverId] },
        isActive: true,
      });

      if (!match) {
        socket.emit('error', { message: 'You can only chat with matched users' });
        return;
      }

      let conversation = await Conversation.findOne({
        participants: { $all: [userId, receiverId] },
        isActive: true
      });

      if (!conversation) {
        conversation = new Conversation({
          participants: [userId, receiverId]
        });
        await conversation.save();
      }

      // Create message instance and set timestamp locally to avoid blocking send path
      const message = new Message({
        conversation: conversation._id,
        sender: userId,
        content,
        messageType
      });

      // Ensure we have a timestamp immediately for clients (do not await save)
      const now = new Date();
      message.createdAt = now;

      // Minimal payload for instant delivery (small and fast)
      const payload = {
        conversationId: conversation._id,
        message: {
          _id: message._id,
          conversation: conversation._id,
          sender: userId,
          content,
          messageType,
          createdAt: now,
          delivered: false,
          isRead: false
        },
        sender: userId,
        timestamp: now
      };

      // Emit to receiver's personal room and conversation room immediately
      io.to(receiverId.toString()).volatile.emit('newMessage', payload);
      io.to(conversationId || conversation._id.toString()).volatile.emit('newMessage', payload);

      // Confirm to sender immediately (fast path)
      socket.emit('messageSent', {
        conversationId: conversation._id,
        message: payload.message,
        success: true
      });

      // Clear typing state for sender in this conversation (stop indicator immediately after send)
      try {
        const key = `${conversation._id.toString()}:${userId}`;
        const timer = typingTimers.get(key);
        if (timer) {
          clearTimeout(timer);
          typingTimers.delete(key);
        }
        socket.to(conversation._id.toString()).emit('userTyping', {
          userId,
          isTyping: false
        });
      } catch (err) {
        console.error('Error clearing typing state on send:', err.message);
      }

      // Persist message and update conversation in background (non-blocking)
      (async () => {
        try {
          // Save message to DB
          message.createdAt = now; // ensure timestamp persists
          await message.save();

          // Update conversation pointers
          try {
            conversation.lastMessage = message._id;
            conversation.lastMessageTime = message.createdAt;
            await conversation.save();
          } catch (err) {
            console.error('Error updating conversation (async):', err.message);
          }

          // Populate sender fields and emit an enriched update to clients
          try {
            await message.populate('sender', 'name profileImage pictures');
            io.to(receiverId.toString()).emit('newMessageUpdate', { conversationId: conversation._id, message });
            socket.emit('messageUpdate', { conversationId: conversation._id, message });
          } catch (err) {
            console.error('Error populating message sender (async):', err.message);
          }
        } catch (err) {
          console.error('Error saving message (async):', err.message);
          // Optionally emit failure back to sender
          socket.emit('messageSaveFailed', { tempId: message._id, reason: err.message });
        }
      })();

      // If receiver is currently connected, mark message as delivered asynchronously
      try {
        const room = io.sockets.adapter.rooms.get(receiverId.toString());
        if (room && room.size > 0) {
          Message.findByIdAndUpdate(message._id, { delivered: true, deliveredAt: new Date() }, { new: true })
            .then((updatedMsg) => {
              if (updatedMsg) {
                io.to(conversation._id.toString()).emit('messageDelivered', {
                  conversationId: conversation._id,
                  messageIds: [updatedMsg._id.toString()],
                  deliveredBy: receiverId,
                  deliveredAt: updatedMsg.deliveredAt
                });
              }
            })
            .catch(err => console.error('Error auto-marking message delivered (async):', err.message));
        }
      } catch (err) {
        console.error('Error checking room for auto-delivery:', err.message);
      }

      // Client acknowledges message delivered
      socket.on('messageDeliveredAck', async (data) => {
        try {
          const { messageId } = data;
          if (!messageId) return;
          const msg = await Message.findById(messageId);
          if (!msg) return;
          // Only recipient can acknowledge delivery
          if (msg.sender.toString() === userId) return;
          if (!msg.delivered) {
            msg.delivered = true;
            msg.deliveredAt = new Date();
            await msg.save();

            io.to(msg.conversation.toString()).emit('messageDelivered', {
              conversationId: msg.conversation,
              messageIds: [msg._id.toString()],
              deliveredBy: userId,
              deliveredAt: msg.deliveredAt
            });
          }
        } catch (err) {
          console.error('messageDeliveredAck error:', err.message);
        }
      });
    } catch (error) {
      console.error('Error sending message:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  socket.on('typing', (data) => {
    const { conversationId, isTyping } = data;
    const key = `${conversationId}:${userId}`;

    if (isTyping) {
      // Broadcast typing start to others in the conversation
      socket.to(conversationId).emit('userTyping', { userId, isTyping: true });

      // Reset existing timer and set a new auto-clear timeout (5s)
      const existing = typingTimers.get(key);
      if (existing) clearTimeout(existing);
      const t = setTimeout(() => {
        socket.to(conversationId).emit('userTyping', { userId, isTyping: false });
        typingTimers.delete(key);
      }, 5000);
      typingTimers.set(key, t);
    } else {
      // Explicit stop typing from client - clear timer and broadcast stop
      const existing = typingTimers.get(key);
      if (existing) {
        clearTimeout(existing);
        typingTimers.delete(key);
      }
      socket.to(conversationId).emit('userTyping', { userId, isTyping: false });
    }

    console.log(`User ${userId} ${isTyping ? 'started' : 'stopped'} typing in ${conversationId}`);
  });

  // Client acknowledges message delivered
  socket.on('messageDeliveredAck', async (data) => {
    try {
      const { messageId } = data;
      if (!messageId) return;
      const message = await Message.findById(messageId);
      if (!message) return;
      // Only recipient can acknowledge delivery
      if (message.sender.toString() === userId) return;
      if (!message.delivered) {
        message.delivered = true;
        message.deliveredAt = new Date();
        await message.save();

        io.to(message.conversation.toString()).emit('messageDelivered', {
          conversationId: message.conversation,
          messageIds: [message._id],
          deliveredBy: userId,
          deliveredAt: message.deliveredAt
        });
      }
    } catch (err) {
      console.error('messageDeliveredAck error:', err.message);
    }
  });

  // Client acknowledges message read (single message)
  socket.on('messageReadAck', async (data) => {
    try {
      const { messageId } = data;
      if (!messageId) return;
      const message = await Message.findById(messageId);
      if (!message) return;
      // Only recipient can mark as read
      if (message.sender.toString() === userId) return;
      if (!message.isRead) {
        message.isRead = true;
        message.readAt = new Date();
        await message.save();

        io.to(message.conversation.toString()).emit('messageRead', {
          conversationId: message.conversation,
          messageIds: [message._id],
          userId,
          readAt: message.readAt
        });
      }
    } catch (err) {
      console.error('messageReadAck error:', err.message);
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id} (User ID: ${userId || 'Unknown'})`);
  });
});

  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

export default app;