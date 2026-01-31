import express from 'express';
import { getConversations, getMessages, sendMessage, markMessagesAsRead, markMessagesAsDelivered, checkChatEligibility } from '../../controllers/user/chat/chatController.js';
import verifyToken from '../../middleware/auth.js';
import checkUserStatus from '../../middleware/userStatus.js';

const chatRouter = express.Router();

chatRouter.get('/conversations', verifyToken, checkUserStatus, getConversations);
chatRouter.get('/messages/:conversationId', verifyToken, checkUserStatus, getMessages);
chatRouter.post('/message', verifyToken, checkUserStatus, sendMessage);
chatRouter.put('/read', verifyToken, checkUserStatus, markMessagesAsRead);
chatRouter.put('/delivered', verifyToken, checkUserStatus, markMessagesAsDelivered);
chatRouter.get('/check-eligibility', verifyToken, checkUserStatus, checkChatEligibility);

export default chatRouter;