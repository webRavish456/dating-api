import express from "express";
import multer from 'multer';
import { filterUser, showUsers } from "../../controllers/userController/profileController.js";
import { updateProfile, deleteUser, debugDeleteUser } from "../../controllers/user/userController.js";
import {
    showPlans,
    getPlanDetails,
    getCurrentPlanBenefits,
    getPremiumStatus,
    activateBoost,
    userPlanHistory,
    purchasePlan,
    upgradePlan,
    cancelSubscription,
    activateFreePlan
} from "../../controllers/user/PlanController.js";
import verifyToken from "../../middleware/auth.js";
import checkUserStatus from "../../middleware/userStatus.js";

const userRouter = express.Router();

const uploadProfileUpdate = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 10,
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'profileImage' || file.fieldname === 'pictures') {
      if (file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('Only image files are allowed for profile images'), false);
      }
    } else {
      cb(null, true);
    }
  }
});

const extractAuthToken = (req, res, next) => {
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  if (authHeader?.startsWith('Bearer ')) {
    req.extractedToken = authHeader.replace('Bearer ', '');
  }
  next();
};

userRouter.post('/', verifyToken, checkUserStatus, showUsers);
userRouter.post('/filterUser', verifyToken, checkUserStatus, filterUser);
userRouter.post('/update-profile',
  extractAuthToken,
  uploadProfileUpdate.fields([
    { name: 'profileImage', maxCount: 1 },
    { name: 'pictures', maxCount: 10 }
  ]),
  verifyToken,
  updateProfile
);

userRouter.get("/showPlans", showPlans);
userRouter.get("/plan/:planId", getPlanDetails);

userRouter.get("/current-plan", verifyToken, checkUserStatus, getCurrentPlanBenefits);
userRouter.get("/premium-status", verifyToken, checkUserStatus, getPremiumStatus);
userRouter.post('/boost', verifyToken, checkUserStatus, activateBoost);
userRouter.get("/plan-history", verifyToken, checkUserStatus, userPlanHistory);
userRouter.post("/purchase-plan", verifyToken, checkUserStatus, purchasePlan);
userRouter.post("/upgrade-plan", verifyToken, checkUserStatus, upgradePlan);
userRouter.post("/cancel-subscription", verifyToken, checkUserStatus, cancelSubscription);
userRouter.post("/activate-free-plan", verifyToken, checkUserStatus, activateFreePlan);

userRouter.post("/planhistory", verifyToken, checkUserStatus, userPlanHistory);

import {
  blockUser,
  unblockUser,
  getBlockedUsers,
  checkBlockStatus,
  reportUser,
  getMyReports
} from "../../controllers/user/userInteractionController.js";

import {
  reportChat,
  getMyReportedChats
} from "../../controllers/user/chatReportingController.js";

import {
  submitSupportTicket,
  getUserSupportTickets,
  getUserTicketDetails,
  replyToUserTicket,
  submitTicketFeedback
} from "../../controllers/user/supportTicketController.js";

userRouter.post('/block/:userId', verifyToken, checkUserStatus, blockUser);
userRouter.delete('/block/:userId', verifyToken, checkUserStatus, unblockUser);
userRouter.get('/blocked', verifyToken, checkUserStatus, getBlockedUsers);
userRouter.get('/block-status/:userId', verifyToken, checkUserStatus, checkBlockStatus);
userRouter.post('/report/:userId', verifyToken, checkUserStatus, reportUser);
userRouter.get('/reports', verifyToken, checkUserStatus, getMyReports);

userRouter.post('/report-chat', verifyToken, checkUserStatus, reportChat);
userRouter.get('/reported-chats', verifyToken, checkUserStatus, getMyReportedChats);

userRouter.post('/support/ticket', verifyToken, checkUserStatus, submitSupportTicket);
userRouter.get('/support/tickets', verifyToken, checkUserStatus, getUserSupportTickets);
userRouter.get('/support/tickets/:ticketId', verifyToken, checkUserStatus, getUserTicketDetails);
userRouter.post('/support/tickets/:ticketId/reply', verifyToken, checkUserStatus, replyToUserTicket);
userRouter.post('/support/tickets/:ticketId/feedback', verifyToken, checkUserStatus, submitTicketFeedback);

userRouter.delete('/delete-account', verifyToken, checkUserStatus, deleteUser);
userRouter.delete('/debug/delete-account', verifyToken, debugDeleteUser);

export default userRouter;


