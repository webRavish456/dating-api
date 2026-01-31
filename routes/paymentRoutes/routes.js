import express from 'express';
import {
  createPaymentOrder,
  verifyPayment,
  getPaymentDetails,
  refundPayment,
  razorpayWebhook
} from '../../controllers/user/paymentController.js';
import verifyToken from '../../middleware/auth.js';
import checkUserStatus from '../../middleware/userStatus.js';

const router = express.Router();

router.post('/create-order', verifyToken, checkUserStatus, createPaymentOrder);
router.post('/verify', verifyToken, checkUserStatus, verifyPayment);
router.get('/details/:paymentId', verifyToken, checkUserStatus, getPaymentDetails);
router.post('/refund', verifyToken, checkUserStatus, refundPayment);

// Public webhook endpoint - expects raw body for signature verification
router.post('/webhook', express.raw({ type: 'application/json' }), razorpayWebhook);

export default router;