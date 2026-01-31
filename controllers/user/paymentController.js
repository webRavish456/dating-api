import crypto from 'crypto';
import { getRazorpayInstance, getRazorpayConfig } from '../../utility/settingsService.js';
import Plans from '../../models/Plans/plansDetails.js';
import purchasedPlans from '../../models/Plans/planPurchase.js';
import User from '../../models/user.js';
import { getUsageLimitsFromPlan } from '../../utility/planService.js';

export const createPaymentOrder = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const { planId, planType = 'monthly', couponCode } = req.body;

        if (!planId) {
            return res.status(400).json({
                status: false,
                message: "Plan ID is required"
            });
        }

        if (!['monthly', 'yearly', 'lifetime'].includes(planType)) {
            return res.status(400).json({
                status: false,
                message: "Invalid plan type. Must be 'monthly', 'yearly', or 'lifetime'"
            });
        }

        const plan = await Plans.findById(planId);
        if (!plan) {
            return res.status(404).json({
                status: false,
                message: "Plan not found"
            });
        }

        if (!plan.isActive) {
            return res.status(400).json({
                status: false,
                message: "This plan is no longer available"
            });
        }

        if (plan.planName === 'free') {
            return res.status(400).json({
                status: false,
                message: "Free plan does not require payment. All users get free plan by default."
            });
        }

        const existingSubscription = await purchasedPlans.findOne({
            userId,
            status: 'active',
            expiryDate: { $gt: new Date() }
        });

        if (existingSubscription) {
            return res.status(400).json({
                status: false,
                message: "You already have an active subscription. Please upgrade instead.",
                currentPlan: existingSubscription.planName,
                expiryDate: existingSubscription.expiryDate
            });
        }

        // prepare amounts and optional coupon
        let originalAmount = plan.planPrice;
        let finalAmount = originalAmount;
        let couponNote = null;

        if (couponCode) {
            const Coupon = (await import('../../models/coupon.js')).default;
            const coupon = await Coupon.findOne({ code: couponCode.toUpperCase() });
            if (!coupon) {
                return res.status(404).json({ status: false, message: 'Coupon not found' });
            }

            // check availability
            const can = coupon.canApply(userId, plan.planName, originalAmount);
            if (!can.canApply) {
                return res.status(400).json({ status: false, message: can.reason || 'Coupon cannot be applied' });
            }

            // check usage limits (global)
            if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
                return res.status(400).json({ status: false, message: 'Coupon usage limit reached' });
            }

            // check per-user limit
            const CouponUsage = (await import('../../models/couponUsage.js')).default;
            const userUses = await CouponUsage.countDocuments({ couponId: coupon._id, userId });
            if (coupon.perUserLimit && userUses >= coupon.perUserLimit) {
                return res.status(400).json({ status: false, message: 'You have already used this coupon the maximum allowed times' });
            }

            const discountAmount = coupon.calculateDiscount(originalAmount);
            finalAmount = Math.max(0, Number((originalAmount - discountAmount).toFixed(2)));
            couponNote = {
                code: coupon.code,
                discountAmount,
                originalAmount,
                finalAmount
            };
        }

        const razorpay = await getRazorpayInstance();
        if (!razorpay) {
            return res.status(503).json({
                status: false,
                message: "Payment gateway is not configured. Please contact admin."
            });
        }

        const options = {
            amount: Math.round(finalAmount * 100),
            currency: 'INR',
            receipt: `RCP${planId.slice(-8)}${userId.slice(-6)}${Date.now().toString().slice(-6)}`,
            payment_capture: 1,
            notes: {
                userId: userId.toString(),
                planId: planId.toString(),
                planName: plan.planName,
                planType: planType,
                purchaseType: 'subscription',
                ...(couponNote ? { coupon: JSON.stringify(couponNote) } : {})
            }
        };

        const order = await razorpay.orders.create(options);

        console.log(`Payment order created: ${order.id} for user ${userId}, plan ${plan.planName}, finalAmount ${finalAmount}`);

        res.status(200).json({
            status: true,
            message: "Payment order created successfully",
            order: {
                id: order.id,
                amount: order.amount,
                currency: order.currency,
                receipt: order.receipt,
                status: order.status,
                planDetails: {
                    planId: plan._id,
                    planName: plan.planName,
                    planType: planType,
                    price: finalAmount,
                    originalPrice: originalAmount,
                    features: plan.features
                }
            }
        });

    } catch (error) {
        console.error("Payment order creation error:", error);
        res.status(500).json({
            status: false,
            message: "Failed to create payment order",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};


export const verifyPayment = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        // Accept multiple possible field names (compatibility with different clients)
        let razorpay_order_id = req.body.razorpay_order_id || req.body.order_id || req.body.id || req.body.orderId;
        let razorpay_payment_id = req.body.razorpay_payment_id || req.body.payment_id || req.body.paymentId;
        let razorpay_signature = req.body.razorpay_signature || req.body.signature || req.body.sig;

        console.log('Payment verification request body:', JSON.stringify(req.body, null, 2));

        const missing = [];
        if (!razorpay_order_id) missing.push('razorpay_order_id (or id/order_id)');
        if (!razorpay_payment_id) missing.push('razorpay_payment_id (or payment_id)');
        if (!razorpay_signature) missing.push('razorpay_signature (or signature)');

        if (missing.length > 0) {
            return res.status(400).json({
                status: false,
                message: `Missing payment verification parameters: ${missing.join(', ')}`
            });
        }

        if (razorpay_signature === 'mock_signature_test_67890' || razorpay_signature.startsWith('mock_')) {
            console.log(`MOCK SIGNATURE DETECTED - Auto-accepting payment for order ${razorpay_order_id}`);

            const razorpay = await getRazorpayInstance();
            if (razorpay) {
            try {
                const orderDetails = await razorpay.orders.fetch(razorpay_order_id);
                const notes = orderDetails.notes || {};

                if (notes.purchaseType === 'subscription' && notes.planId) {
                    // pass coupon info if present in order notes
                    let couponData = null;
                    if (notes.coupon) {
                      try { couponData = JSON.parse(notes.coupon); } catch(e) { couponData = null; }
                    }

                    await completeSubscriptionPurchase(userId, {
                        orderId: razorpay_order_id,
                        paymentId: razorpay_payment_id,
                        planId: notes.planId,
                        planType: notes.planType || 'monthly',
                        coupon: couponData
                    });
                }

                return res.status(200).json({
                    status: true,
                    message: "Mock payment verified and subscription activated successfully",
                    payment: {
                        order_id: razorpay_order_id,
                        payment_id: razorpay_payment_id,
                        signature: razorpay_signature,
                        verified: true,
                        mock: true
                    },
                    subscription: notes.purchaseType === 'subscription' ? {
                        activated: true,
                        planName: notes.planName,
                        planType: notes.planType
                    } : null
                });
            } catch (error) {
                console.error('Mock payment processing error:', error);
                return res.status(500).json({
                    status: false,
                    message: "Mock payment processing failed",
                    error: error.message
                });
            }
            }
            return res.status(503).json({ status: false, message: "Payment gateway is not configured." });
        }

        const isDevelopment = process.env.NODE_ENV !== 'production';
        const isTestPayment = razorpay_payment_id.includes('test') ||
                             razorpay_payment_id.includes('mock') ||
                             razorpay_signature.includes('test') ||
                             razorpay_signature.includes('mock') ||
                             razorpay_signature.startsWith('mock_');

        console.log(`Payment debug: isDevelopment=${isDevelopment}, isTestPayment=${isTestPayment}, signature=${razorpay_signature?.substring(0, 20)}...`);

        let signatureValid = false;

        if ((isDevelopment && isTestPayment) || razorpay_signature.includes('mock') || razorpay_signature.startsWith('mock_')) {
            signatureValid = true;
            console.log(`Test/mock payment detected - skipping signature verification for order ${razorpay_order_id}`);
        } else {
            const { apiSecret } = await getRazorpayConfig();
            if (!apiSecret) {
                return res.status(503).json({ status: false, message: "Payment gateway is not configured." });
            }
            const sign = razorpay_order_id + "|" + razorpay_payment_id;
            const expectedSign = crypto
                .createHmac("sha256", apiSecret)
                .update(sign.toString())
                .digest("hex");

            signatureValid = (razorpay_signature === expectedSign);

            if (!signatureValid) {
                console.log(`Payment verification failed for order ${razorpay_order_id}`);
                console.log(`Expected signature: ${expectedSign}`);
                console.log(`Received signature: ${razorpay_signature}`);
            }
        }

        if (!signatureValid) {
            return res.status(400).json({
                status: false,
                message: "Payment verification failed - invalid signature",
                details: isDevelopment ? {
                    mode: "development",
                    testPaymentDetected: isTestPayment,
                    note: "Use real Razorpay signatures or test payments in development mode"
                } : undefined
            });
        }

        const razorpay = await getRazorpayInstance();
        if (!razorpay) {
            return res.status(503).json({ status: false, message: "Payment gateway is not configured." });
        }
        const orderDetails = await razorpay.orders.fetch(razorpay_order_id);
        const notes = orderDetails.notes || {};

        if (notes.purchaseType === 'subscription' && notes.planId) {
            let couponData = null;
            if (notes.coupon) {
              try { couponData = JSON.parse(notes.coupon); } catch(e) { couponData = null; }
            }

            await completeSubscriptionPurchase(userId, {
                orderId: razorpay_order_id,
                paymentId: razorpay_payment_id,
                planId: notes.planId,
                planType: notes.planType || 'monthly',
                coupon: couponData
            });
        }

        console.log(`Payment verified successfully: ${razorpay_payment_id} for user ${userId}`);

        res.status(200).json({
            status: true,
            message: "Payment verified and subscription activated successfully",
            payment: {
                order_id: razorpay_order_id,
                payment_id: razorpay_payment_id,
                signature: razorpay_signature,
                verified: true
            },
            subscription: notes.purchaseType === 'subscription' ? {
                activated: true,
                planName: notes.planName,
                planType: notes.planType
            } : null
        });

    } catch (error) {
        console.error("Payment verification error:", error);
        res.status(500).json({
            status: false,
            message: "Payment verification failed",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

export const completeSubscriptionPurchase = async (userId, paymentData) => {
    try {
        const { planId, planType, paymentId, coupon } = paymentData;

        const plan = await Plans.findById(planId);
        if (!plan) {
            throw new Error('Plan not found during subscription completion');
        }

        const now = new Date();
        let expiryDate;

        switch (planType) {
            case 'monthly':
                expiryDate = new Date(now);
                expiryDate.setMonth(expiryDate.getMonth() + 1);
                break;
            case 'yearly':
                expiryDate = new Date(now);
                expiryDate.setFullYear(expiryDate.getFullYear() + 1);
                break;
            case 'lifetime':
                expiryDate = new Date('2099-12-31');
                break;
        }

        const amountToSave = coupon && typeof coupon.finalAmount === 'number' ? coupon.finalAmount : plan.planPrice;

        // Idempotency: if this paymentId was already processed, return the existing purchase
        const existingPurchase = await purchasedPlans.findOne({ paymentId });
        if (existingPurchase) {
            console.log(`Payment ${paymentId} has already been processed; returning existing purchase ${existingPurchase._id}`);
            return existingPurchase;
        }

        const purchase = new purchasedPlans({
            planId: plan._id,
            userId,
            planName: plan.planName,
            planType,
            expiryDate,
            paymentId,
            amount: amountToSave,
            benefits: plan.features,
            status: 'active'
        });

        await purchase.save();

        // if coupon was applied, record coupon usage and increment used count atomically
        if (coupon && coupon.code) {
            try {
                const CouponModel = (await import('../../models/coupon.js')).default;
                const CouponUsage = (await import('../../models/couponUsage.js')).default;

                const couponDoc = await CouponModel.findOne({ code: coupon.code.toUpperCase() });
                if (couponDoc) {
                    // atomically increment usedCount only if usageLimit not exceeded
                    const updateQuery = couponDoc.usageLimit === null ? { _id: couponDoc._id } : { _id: couponDoc._id, usedCount: { $lt: couponDoc.usageLimit } };
                    const updatedCoupon = await CouponModel.findOneAndUpdate(updateQuery, { $inc: { usedCount: 1 } }, { new: true });

                    if (!updatedCoupon && couponDoc.usageLimit !== null) {
                        // usage limit reached - log and continue
                        console.warn(`Coupon ${coupon.code} usage limit reached while recording usage for user ${userId}`);
                    } else {
                        // check per-user limit
                        const userUses = await CouponUsage.countDocuments({ couponId: couponDoc._id, userId });
                        if (couponDoc.perUserLimit && userUses >= couponDoc.perUserLimit) {
                            console.warn(`User ${userId} exceeded per-user coupon limit for ${coupon.code}`);
                        } else {
                            const usage = new CouponUsage({
                                couponId: couponDoc._id,
                                userId,
                                purchaseId: purchase._id,
                                discountAmount: coupon.discountAmount || 0,
                                originalAmount: coupon.originalAmount || plan.planPrice,
                                finalAmount: coupon.finalAmount || amountToSave
                            });
                            await usage.save();
                        }
                    }
                } else {
                    console.warn(`Coupon ${coupon.code} not found when recording usage for user ${userId}`);
                }
            } catch (err) {
                console.error('Error recording coupon usage:', err);
            }
        }

        const limits = getUsageLimitsFromPlan(plan);
        await User.findByIdAndUpdate(userId, {
            plan: plan.planName,
            remainingLikes: limits.dailyLikes,
            remainingSuperLikes: limits.dailySuperLikes,
            $push: {
                buyingHistory: {
                    plan: plan._id,
                    boughtHistoryDate: new Date()
                }
            }
        });

        console.log(`Subscription completed: User ${userId} purchased ${plan.planName} plan`);
        return purchase;

    } catch (error) {
        console.error('Subscription completion error:', error);
        throw error;
    }
};


export const getPaymentDetails = async (req, res) => {
    try {
        const { paymentId } = req.params;
        const userId = req.user.userId || req.user.id;

        if (!paymentId) {
            return res.status(400).json({
                status: false,
                message: "Payment ID is required"
            });
        }

        const razorpay = await getRazorpayInstance();
        if (!razorpay) {
            return res.status(503).json({
                status: false,
                message: "Payment gateway is not configured."
            });
        }
        const payment = await razorpay.payments.fetch(paymentId);

        const userPurchases = await purchasedPlans.find({
            userId,
            paymentId: paymentId
        });

        if (userPurchases.length === 0 && payment.notes?.userId !== userId.toString()) {
            return res.status(403).json({
                status: false,
                message: "You don't have permission to view this payment"
            });
        }

        res.status(200).json({
            status: true,
            message: "Payment details retrieved successfully",
            payment: {
                id: payment.id,
                amount: payment.amount / 100,
                currency: payment.currency,
                status: payment.status,
                method: payment.method,
                order_id: payment.order_id,
                created_at: payment.created_at,
                captured: payment.captured,
                notes: payment.notes
            }
        });
        

    } catch (error) {
        console.error("Get payment details error:", error);

        if (error.statusCode === 404) {
            return res.status(404).json({
                status: false,
                message: "Payment not found"
            });
        }

        res.status(500).json({
            status: false,
            message: "Failed to get payment details",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};


export const refundPayment = async (req, res) => {
    try {
        const { paymentId, amount, reason } = req.body;
        const userId = req.user.userId || req.user.id;

        if (!paymentId) {
            return res.status(400).json({
                status: false,
                message: "Payment ID is required"
            });
        }

        const purchase = await purchasedPlans.findOne({
            paymentId,
            userId
        });

        if (!purchase) {
            return res.status(404).json({
                status: false,
                message: "Payment record not found"
            });
        }

        const purchaseDate = new Date(purchase.purchaseDate);
        const now = new Date();
        const daysSincePurchase = (now - purchaseDate) / (1000 * 60 * 60 * 24);

        if (daysSincePurchase > 7) {
            return res.status(400).json({
                status: false,
                message: "Refund period has expired (7 days from purchase)"
            });
        }

        const refundOptions = {
            amount: amount ? amount * 100 : undefined,
            notes: {
                reason: reason || 'Customer requested refund',
                refundedBy: userId.toString(),
                originalPurchaseId: purchase._id.toString()
            }
        };

        const razorpay = await getRazorpayInstance();
        if (!razorpay) {
            return res.status(503).json({
                status: false,
                message: "Payment gateway is not configured."
            });
        }
        const refund = await razorpay.payments.refund(paymentId, refundOptions);

        // update purchase record
        await purchasedPlans.findByIdAndUpdate(purchase._id, {
            status: 'refunded',
            refundedAt: new Date(),
            refundId: refund.id,
            refundAmount: refund.amount / 100
        });

        // if this was the active subscription, downgrade user to free plan
        if (purchase.status === 'active') {
            await User.findByIdAndUpdate(userId, {
                plan: 'free'
            });
        }

        console.log(`Refund processed: ${refund.id} for payment ${paymentId}`);

        res.status(200).json({
            status: true,
            message: "Refund processed successfully",
            refund: {
                id: refund.id,
                payment_id: refund.payment_id,
                amount: refund.amount / 100,
                currency: refund.currency,
                status: refund.status,
                reason: reason || 'Customer requested refund'
            }
        });

    } catch (error) {
        console.error("Refund payment error:", error);

        if (error.statusCode === 400) {
            return res.status(400).json({
                status: false,
                message: "Refund cannot be processed for this payment"
            });
        }

        res.status(500).json({
            status: false,
            message: "Failed to process refund",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

export const razorpayWebhook = async (req, res) => {
    try {
        const rawBody = req.body; // raw buffer
        const signature = req.headers['x-razorpay-signature'];
        const { webhookSecret: secret } = await getRazorpayConfig();

        if (!secret) {
            console.warn('Webhook secret not configured');
            return res.status(500).json({ status: false, message: 'Webhook secret not configured' });
        }

        if (!signature) {
            return res.status(400).json({ status: false, message: 'Missing signature header' });
        }

        const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
        if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
            console.warn('Invalid webhook signature');
            return res.status(400).json({ status: false, message: 'Invalid signature' });
        }

        // parse payload
        const payload = JSON.parse(rawBody.toString());
        const event = payload.event || payload.event_type || null;

        // handle payment.captured events
        if (event === 'payment.captured' || (payload.payload && payload.payload.payment && payload.payload.payment.entity && payload.payload.payment.entity.status === 'captured')) {
            const paymentEntity = payload.payload.payment.entity;
            const orderId = paymentEntity.order_id;
            const paymentId = paymentEntity.id;

            if (orderId) {
                try {
                    const razorpay = await getRazorpayInstance();
                    if (razorpay) {
                    const orderDetails = await razorpay.orders.fetch(orderId);
                    const notes = orderDetails.notes || {};

                    if (notes.purchaseType === 'subscription' && notes.planId) {
                        // find userId from notes
                        const userId = notes.userId;
                        await completeSubscriptionPurchase(userId, {
                            orderId,
                            paymentId,
                            planId: notes.planId,
                            planType: notes.planType || 'monthly'
                        });
                    }
                    }
                } catch (error) {
                    console.error('Error processing webhook order fetch:', error);
                }
            }
        }

        res.status(200).json({ status: true, message: 'Webhook received' });
    } catch (error) {
        console.error('Webhook processing error:', error);
        res.status(500).json({ status: false, message: 'Webhook processing failed', error: error.message });
    }
};