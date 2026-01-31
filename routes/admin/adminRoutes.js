import express from 'express';
import { superAdminOnly, adminOnly, moderatorAndAbove, canViewStaff, canManageStaff, canViewUsers, canEditUsers, canDeleteUsers, canBanUsers, canViewReports, canModerateReports, canViewMatches, canModerateMatches, canViewCMS, canEditCMS, canPublishCMS, canViewPlans, canEditPlans, canViewPayments, canConfigurePayments, canViewAnalytics, canViewSupport, canRespondSupport, staffOnly } from '../../middleware/roleAuth.js';

import { staffLogin, staffLogout } from '../../controllers/auth/admin/adminAuthController.js';

import { userManagement, deleteUser, UpdateStatus, getUserDetails, getUserMatches, approveRejectProfile, bulkProfileAction, banUser, unbanUser, getBannedUsers } from '../../controllers/adminController/userManagementController.js';

import {
  getAllStaff,
  getStaffDetails,
  createStaff,
  updateStaff,
  deleteStaff,
  updateStaffStatus,
  updateStaffPermissions,
  getStaffLoginHistory,
  getStaffStats,
  getMyProfile,
  updateMyProfile
} from '../../controllers/adminController/staffManagementController.js';

import {
  getSystemAnalytics,
  getUserGrowth, 
  searchUsers,
  getUserActivity,
  getGeographicAnalytics,
  getFeatureUsageAnalytics,
  getTimeBasedTrends,
  getRevenueAnalytics
} from '../../controllers/adminController/analyticsController.js';

import {
  getStaticPages,
  getStaticPage,
  updateStaticPage,
  getBlogPosts,
  getBlogPost,
  createBlogPost,
  updateBlogPost,
  deleteBlogPost
} from '../../controllers/adminController/cmsController.js';

import {
  getAllPlans,
  createPlan,
  updatePlan,
  deletePlan,
  getPlanAnalytics
} from '../../controllers/adminController/planManagementController.js';

import {
  getAllCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  getCouponUsage,
  getCouponAnalytics
} from '../../controllers/adminController/couponManagementController.js';

import {
  getPaymentConfig,
  getEmailConfig,
  updateEmailConfig,
  updateRazorpayConfig,
  updateStripeConfig,
  testPaymentGateway,
  getPaymentStats
} from '../../controllers/adminController/paymentGatewayController.js';

import {
  getPurchaseHistory,
  getPurchaseAnalytics,
  getPurchaseDetails
} from '../../controllers/adminController/purchaseHistoryController.js';

import {
  getMatchConnections,
  getMatchAnalytics,
  getFlaggedChats,
  getFlaggedChatAnalytics,
  updateFlaggedChatStatus,
  deleteOffensiveConversation,
  getConversationDetails
} from '../../controllers/adminController/matchChatMonitoringController.js';

import {
  getAllReports,
  getReportDetails,
  updateReportStatus,
  getReportsStats,
  bulkUpdateReports
} from '../../controllers/adminController/reportManagementController.js';

import { showUserDetails, generateUserReport } from '../../controllers/managerController/userReportsController.js';

import { manualResetDailyLikes } from '../../utility/dailyResetService.js';

import {
  getSupportTickets,
  getSupportTicketAnalytics,
  getTicketDetails,
  assignTicket,
  replyToTicket,
  updateTicketStatus,
  bulkUpdateTickets
} from '../../controllers/adminController/supportTicketController.js';

const adminRouter = express.Router();

adminRouter.post('/auth/login', staffLogin);
adminRouter.post('/auth/logout', staffLogout);

adminRouter.get('/users', canViewUsers, userManagement);
adminRouter.get('/users/search', canViewUsers, searchUsers);
adminRouter.get('/users/:userId/activity', canViewUsers, getUserActivity);
adminRouter.get('/users/:userId/details', canViewUsers, getUserDetails);
adminRouter.get('/users/:userId/matches', canViewUsers, getUserMatches);
adminRouter.patch('/users/:userId/approve', canEditUsers, approveRejectProfile);
adminRouter.post('/users/bulk-action', canEditUsers, bulkProfileAction);
adminRouter.post('/users/:userId/ban', canBanUsers, banUser);
adminRouter.delete('/users/:userId/ban', canBanUsers, unbanUser);
adminRouter.get('/users/banned', canViewUsers, getBannedUsers);
adminRouter.delete('/users/:userId', canDeleteUsers, deleteUser);
adminRouter.patch('/users/:userId/status', canEditUsers, UpdateStatus);

adminRouter.get('/staff', canViewStaff, getAllStaff);
adminRouter.get('/staff/stats', canViewStaff, getStaffStats);
adminRouter.get('/staff/:staffId', canViewStaff, getStaffDetails);
adminRouter.post('/staff', canManageStaff, createStaff);
adminRouter.put('/staff/:staffId', canManageStaff, updateStaff);
adminRouter.delete('/staff/:staffId', canManageStaff, deleteStaff);
adminRouter.patch('/staff/:staffId/status', canManageStaff, updateStaffStatus);
adminRouter.patch('/staff/:staffId/permissions', canManageStaff, updateStaffPermissions);
adminRouter.get('/staff/:staffId/login-history', canManageStaff, getStaffLoginHistory);

adminRouter.get('/profile', staffOnly, getMyProfile);
adminRouter.put('/profile', staffOnly, updateMyProfile);

adminRouter.get('/reports', canViewReports, getAllReports);
adminRouter.get('/reports/stats', canViewReports, getReportsStats);
adminRouter.get('/reports/:reportId', canViewReports, getReportDetails);
adminRouter.patch('/reports/:reportId', canModerateReports, updateReportStatus);
adminRouter.post('/reports/bulk-update', canModerateReports, bulkUpdateReports);

adminRouter.get('/reports/users', moderatorAndAbove, generateUserReport);
adminRouter.post('/users/details', moderatorAndAbove, showUserDetails);

adminRouter.post('/system/reset-daily-likes', adminOnly, manualResetDailyLikes);

adminRouter.get('/analytics/system', canViewAnalytics, getSystemAnalytics);
adminRouter.get('/analytics/user-growth', canViewAnalytics, getUserGrowth);
adminRouter.get('/analytics/geographic', canViewAnalytics, getGeographicAnalytics);
adminRouter.get('/analytics/feature-usage', canViewAnalytics, getFeatureUsageAnalytics);
adminRouter.get('/analytics/trends', canViewAnalytics, getTimeBasedTrends);
adminRouter.get('/analytics/revenue', canViewAnalytics, getRevenueAnalytics);

adminRouter.get('/cms/pages', canViewCMS, getStaticPages);
adminRouter.get('/cms/pages/:pageKey', canViewCMS, getStaticPage);
adminRouter.put('/cms/pages/:pageKey', canEditCMS, updateStaticPage);

adminRouter.get('/cms/blog', canViewCMS, getBlogPosts);
adminRouter.get('/cms/blog/:postId', canViewCMS, getBlogPost);
adminRouter.post('/cms/blog', canPublishCMS, createBlogPost);
adminRouter.put('/cms/blog/:postId', canEditCMS, updateBlogPost);
adminRouter.delete('/cms/blog/:postId', canEditCMS, deleteBlogPost);

adminRouter.get('/plans', canViewPlans, getAllPlans);
adminRouter.post('/plans', canEditPlans, createPlan);
adminRouter.put('/plans/:planId', canEditPlans, updatePlan);
adminRouter.delete('/plans/:planId', canEditPlans, deletePlan);
adminRouter.get('/plans/analytics', canViewPlans, getPlanAnalytics);

adminRouter.get('/coupons', canViewPlans, getAllCoupons);
adminRouter.post('/coupons', canEditPlans, createCoupon);
adminRouter.put('/coupons/:couponId', canEditPlans, updateCoupon);
adminRouter.patch('/coupons/:couponId', canEditPlans, updateCoupon);
adminRouter.delete('/coupons/:couponId', canEditPlans, deleteCoupon);
adminRouter.get('/coupons/:couponId/usage', canViewPlans, getCouponUsage);
adminRouter.get('/coupons/analytics', canViewPlans, getCouponAnalytics);

adminRouter.get('/payment/config', canViewPayments, getPaymentConfig);
adminRouter.get('/settings/email', canViewPayments, getEmailConfig);
adminRouter.put('/settings/email', canConfigurePayments, updateEmailConfig);
adminRouter.put('/payment/razorpay', canConfigurePayments, updateRazorpayConfig);
adminRouter.put('/payment/stripe', canConfigurePayments, updateStripeConfig);
adminRouter.post('/payment/test-gateway', canConfigurePayments, testPaymentGateway);
adminRouter.get('/payment/stats', canViewPayments, getPaymentStats);

adminRouter.get('/purchases', canViewPayments, getPurchaseHistory);
adminRouter.get('/purchases/analytics', canViewPayments, getPurchaseAnalytics);
adminRouter.get('/purchases/:purchaseId', canViewPayments, getPurchaseDetails);

adminRouter.get('/matches', canViewMatches, getMatchConnections);
adminRouter.get('/matches/analytics', canViewMatches, getMatchAnalytics);

adminRouter.get('/chats/flagged', canViewMatches, getFlaggedChats);
adminRouter.get('/chats/flagged/analytics', canViewMatches, getFlaggedChatAnalytics);
adminRouter.patch('/chats/flagged/:reportId', canModerateMatches, updateFlaggedChatStatus);

adminRouter.get('/conversations/:conversationId', canViewMatches, getConversationDetails);
adminRouter.delete('/conversations/:conversationId', canModerateMatches, deleteOffensiveConversation);

adminRouter.get('/support/tickets', canViewSupport, getSupportTickets);
adminRouter.get('/support/tickets/analytics', canViewSupport, getSupportTicketAnalytics);
adminRouter.get('/support/tickets/:ticketId', canViewSupport, getTicketDetails);
adminRouter.patch('/support/tickets/:ticketId/assign', canViewSupport, assignTicket);
adminRouter.post('/support/tickets/:ticketId/reply', canRespondSupport, replyToTicket);
adminRouter.patch('/support/tickets/:ticketId/status', canRespondSupport, updateTicketStatus);
adminRouter.post('/support/tickets/bulk-update', canRespondSupport, bulkUpdateTickets);

export default adminRouter;
