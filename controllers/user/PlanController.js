import Plans from "../../models/Plans/plansDetails.js";
import purchasedPlans from "../../models/Plans/planPurchase.js";
import User from "../../models/user.js";
import { getUsageLimitsFromPlan } from "../../utility/planService.js";

/**
 * Plan Controller - Comprehensive subscription management
 * Handles plan fetching, purchasing, upgrades, cancellations, and usage tracking
 */

/**
 * Get all available subscription plans
 * @route GET /api/user/showPlans
 * @access Public
 */
export const showPlans = async (req, res) => {
    try {
        const plans = await Plans.find({ isActive: true })
            .select('-__v -createdAt -updatedAt')
            .sort({ planPrice: 1 });

        const formattedPlans = plans.map(plan => ({
            id: plan._id,
            name: plan.planName,
            displayName: plan.planName.charAt(0).toUpperCase() + plan.planName.slice(1),
            price: plan.planPrice,
            currency: 'INR',
            features: plan.features,
            popular: plan.planName === 'premium', // Mark premium as popular
            recommended: plan.planName === 'premium'
        }));

        return res.status(200).json({
            status: true,
            message: "Available plans fetched successfully",
            count: formattedPlans.length,
            plans: formattedPlans
        });

    } catch (error) {
        console.error("Show plans error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to fetch plans",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Get detailed information about a specific plan
 * @route GET /api/user/plan/:planId
 * @access Public
 */
export const getPlanDetails = async (req, res) => {
    try {
        const { planId } = req.params;

        if (!planId) {
            return res.status(400).json({
                status: false,
                message: "Plan ID is required"
            });
        }

        const plan = await Plans.findById(planId).select('-__v -createdAt -updatedAt');

        if (!plan) {
            return res.status(404).json({
                status: false,
                message: "Plan not found"
            });
        }

        if (!plan.isActive) {
            return res.status(404).json({
                status: false,
                message: "Plan is no longer available"
            });
        }

        return res.status(200).json({
            status: true,
            message: "Plan details fetched successfully",
            plan: {
                id: plan._id,
                name: plan.planName,
                displayName: plan.planName.charAt(0).toUpperCase() + plan.planName.slice(1),
                price: plan.planPrice,
                currency: 'INR',
                features: plan.features,
                description: getPlanDescription(plan.planName)
            }
        });

    } catch (error) {
        console.error("Get plan details error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to fetch plan details",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Activate free plan for user (no payment required)
 * @route POST /api/user/activate-free-plan
 * @access Private
 */
export const activateFreePlan = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;

        const user = await User.findById(userId).select('plan');
        if (!user) {
            return res.status(404).json({
                status: false,
                message: "User not found"
            });
        }

        if (user.plan === 'free') {
            return res.status(400).json({
                status: false,
                message: "You already have the free plan activated"
            });
        }

        const freePlan = await Plans.findOne({ planName: 'free' });
        if (!freePlan) {
            return res.status(404).json({
                status: false,
                message: "Free plan not found"
            });
        }

        const activeSubscription = await purchasedPlans.findOne({
            userId,
            status: 'active',
            expiryDate: { $gt: new Date() }
        });

        if (activeSubscription) {
            return res.status(400).json({
                status: false,
                message: "You have an active paid subscription. Cannot activate free plan.",
                currentPlan: activeSubscription.planName,
                expiryDate: activeSubscription.expiryDate
            });
        }

        const limits = getUsageLimitsFromPlan(freePlan);
        await User.findByIdAndUpdate(userId, {
            plan: 'free',
            remainingLikes: limits.dailyLikes,
            remainingSuperLikes: limits.dailySuperLikes,
            $push: {
                buyingHistory: {
                    plan: freePlan._id,
                    boughtHistoryDate: new Date()
                }
            }
        });

        console.log(`Free plan activated for user ${userId}`);

        return res.status(200).json({
            status: true,
            message: "Free plan activated successfully",
            plan: {
                name: 'free',
                displayName: 'Free',
                features: freePlan.features,
                activated: true
            }
        });

    } catch (error) {
        console.error("Activate free plan error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to activate free plan",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

// ==================== USER PLAN MANAGEMENT ====================

/**
 * Get user's current plan status and benefits
 * @route GET /api/user/current-plan
 * @access Private
 */
export const getCurrentPlanBenefits = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;

        const user = await User.findById(userId).select('plan buyingHistory');
        if (!user) {
            return res.status(404).json({
                status: false,
                message: "User not found"
            });
        }

        const plan = await Plans.findOne({ planName: user.plan });
        if (!plan) {
            return res.status(404).json({
                status: false,
                message: "Current plan details not found"
            });
        }

        const activeSubscription = await purchasedPlans.findOne({
            userId,
            status: 'active'
        }).sort({ expiryDate: -1 }).populate('planId', 'planName features');

        let daysRemaining = null;
        let isExpiringSoon = false;

        if (activeSubscription) {
            const now = new Date();
            const expiry = new Date(activeSubscription.expiryDate);
            daysRemaining = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
            isExpiringSoon = daysRemaining <= 7; // Warn if expiring within 7 days
        }

        return res.status(200).json({
            status: true,
            message: "Current plan benefits fetched successfully",
            currentPlan: {
                id: plan._id,
                name: user.plan,
                displayName: user.plan.charAt(0).toUpperCase() + user.plan.slice(1),
                features: plan.features,
                limits: getPlanLimits(user.plan)
            },
            subscription: activeSubscription ? {
                id: activeSubscription._id,
                planId: activeSubscription.planId ? activeSubscription.planId._id : null,
                userId: activeSubscription.userId,
                planName: activeSubscription.planName,
                planType: activeSubscription.planType,
                purchaseDate: activeSubscription.purchaseDate,
                expiryDate: activeSubscription.expiryDate,
                paymentId: activeSubscription.paymentId,
                amount: activeSubscription.amount,
                currency: activeSubscription.currency,
                status: activeSubscription.status,
                daysRemaining,
                isExpiringSoon,
                autoRenew: activeSubscription.autoRenew || false
            } : null,
            hasActiveSubscription: !!activeSubscription
        });

    } catch (error) {
        console.error("Get current plan benefits error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to fetch plan benefits",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Get user's complete plan history and purchase records
 * @route GET /api/user/plan-history
 * @access Private
 */
export const userPlanHistory = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;

        const user = await User.findById(userId).select('plan buyingHistory');
        if (!user) {
            return res.status(404).json({
                status: false,
                message: "User not found"
            });
        }

        const purchaseHistory = await purchasedPlans
            .find({ userId })
            .populate('planId', 'planName features planPrice')
            .select('-__v -createdAt -updatedAt')
            .sort({ purchaseDate: -1 });

        const activeSubscription = await purchasedPlans
            .findOne({
                userId,
                status: 'active',
                expiryDate: { $gt: new Date() }
            })
            .populate('planId', 'planName features')
            .sort({ expiryDate: -1 });

        const formattedHistory = purchaseHistory.map(purchase => ({
            id: purchase._id,
            planName: purchase.planName,
            planType: purchase.planType,
            amount: purchase.amount,
            currency: 'INR',
            purchaseDate: purchase.purchaseDate,
            expiryDate: purchase.expiryDate,
            status: purchase.status,
            paymentId: purchase.paymentId,
            features: purchase.benefits || purchase.planId?.features
        }));

        return res.status(200).json({
            status: true,
            message: "Plan history fetched successfully",
            currentPlan: user.plan,
            activeSubscription: activeSubscription ? {
                id: activeSubscription._id,
                planName: activeSubscription.planName,
                planType: activeSubscription.planType,
                expiryDate: activeSubscription.expiryDate,
                features: activeSubscription.benefits || activeSubscription.planId?.features
            } : null,
            purchaseHistory: formattedHistory,
            totalPurchases: formattedHistory.length
        });

    } catch (error) {
        console.error("User plan history error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to fetch plan history",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

// ==================== Premium status endpoint ====================
export const getPremiumStatus = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const user = await User.findById(userId).select('plan remainingLikes remainingSuperLikes');
        if (!user) return res.status(404).json({ status: false, message: 'User not found' });

        const activeSubscription = await purchasedPlans.findOne({ userId, status: 'active', expiryDate: { $gt: new Date() } }).populate('planId', 'planName features');

        // Base plan defaults
        const basePlan = await Plans.findOne({ planName: user.plan });
        let features = basePlan?.features ? { ...basePlan.features } : {};
        let limits = getPlanLimits(user.plan || 'free');

        if (activeSubscription) {
            const subFeatures = activeSubscription.benefits || activeSubscription.planId?.features || {};
            features = { ...features, ...subFeatures };
            limits = {
                dailyLikes: features.dailyLikes ?? limits.dailyLikes,
                dailySuperLikes: features.dailySuperLikes ?? limits.dailySuperLikes,
                unlimitedSwipes: features.unlimitedSwipes ?? limits.unlimitedSwipes
            };
        }

        return res.status(200).json({
            status: true,
            userId,
            plan: user.plan,
            remainingLikes: user.remainingLikes,
            remainingSuperLikes: user.remainingSuperLikes,
            features,
            limits,
            hasActiveSubscription: !!activeSubscription,
            subscription: activeSubscription ? {
                id: activeSubscription._id,
                planName: activeSubscription.planName,
                expiryDate: activeSubscription.expiryDate
            } : null
        });

    } catch (err) {
        console.error('Get premium status error:', err.message);
        return res.status(500).json({ status: false, message: 'Internal server error' });
    }
};

// Activate a short profile boost for the user (requires plan feature `boostProfile`)
export const activateBoost = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const { durationHours = 4 } = req.body;

        if (!durationHours || durationHours <= 0) {
            return res.status(400).json({ status: false, message: 'Invalid boost duration' });
        }

        const user = await User.findById(userId).select('plan');
        if (!user) return res.status(404).json({ status: false, message: 'User not found' });

        const activeSubscription = await purchasedPlans.findOne({ userId, status: 'active', expiryDate: { $gt: new Date() } }).populate('planId', 'features');
        const basePlan = await Plans.findOne({ planName: user.plan });

        let features = basePlan?.features || {};
        if (activeSubscription) features = { ...features, ...(activeSubscription.benefits || activeSubscription.planId?.features || {}) };

        if (!features.boostProfile) return res.status(403).json({ status: false, message: 'Boost not available on your plan' });

        const boostUntil = new Date(Date.now() + durationHours * 60 * 60 * 1000);
        await User.findByIdAndUpdate(userId, { boostUntil });

        return res.status(200).json({ status: true, message: 'Boost activated', boostUntil });

    } catch (err) {
        console.error('Activate boost error:', err.message);
        return res.status(500).json({ status: false, message: 'Internal server error' });
    }
};

// ==================== PLAN PURCHASE & SUBSCRIPTION ====================

/**
 * Purchase a subscription plan
 * @route POST /api/user/purchase-plan
 * @access Private
 */
export const purchasePlan = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const { planId, paymentId, planType = 'monthly' } = req.body;

        if (!planId || !paymentId) {
            return res.status(400).json({
                status: false,
                message: "Plan ID and payment ID are required"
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

        // Check if user already has an active subscription
        const existingSubscription = await purchasedPlans.findOne({
            userId,
            status: 'active',
            expiryDate: { $gt: new Date() }
        });

        if (existingSubscription) {
            return res.status(400).json({
                status: false,
                message: "You already have an active subscription. Please upgrade or wait for it to expire.",
                currentSubscription: {
                    planName: existingSubscription.planName,
                    expiryDate: existingSubscription.expiryDate
                }
            });
        }

        // Calculate expiry date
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
                expiryDate = new Date('2099-12-31'); // Far future date
                break;
        }

        // Create purchase record
        const purchase = new purchasedPlans({
            planId: plan._id,
            userId,
            planName: plan.planName,
            planType,
            expiryDate,
            paymentId,
            amount: plan.planPrice,
            benefits: plan.features,
            status: 'active'
        });

        await purchase.save();

        // Update user's current plan and add to buying history
        await User.findByIdAndUpdate(userId, {
            plan: plan.planName,
            $push: {
                buyingHistory: {
                    plan: plan._id,
                    boughtHistoryDate: new Date()
                }
            }
        });

        const limits = getUsageLimitsFromPlan(plan);
        await User.findByIdAndUpdate(userId, {
            remainingLikes: limits.dailyLikes,
            remainingSuperLikes: limits.dailySuperLikes,
        });

        return res.status(200).json({
            status: true,
            message: `${plan.planName.charAt(0).toUpperCase() + plan.planName.slice(1)} plan purchased successfully`,
            purchase: {
                id: purchase._id,
                planName: plan.planName,
                planType,
                expiryDate,
                features: plan.features,
                amount: plan.planPrice,
                currency: 'INR'
            }
        });

    } catch (error) {
        console.error("Purchase plan error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to purchase plan",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Upgrade or change user's current plan
 * @route POST /api/user/upgrade-plan
 * @access Private
 */
export const upgradePlan = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;
        const { planId, paymentId, planType = 'monthly' } = req.body;

        if (!planId || !paymentId) {
            return res.status(400).json({
                status: false,
                message: "Plan ID and payment ID are required"
            });
        }

        // Get new plan details
        const newPlan = await Plans.findById(planId);
        if (!newPlan) {
            return res.status(404).json({
                status: false,
                message: "New plan not found"
            });
        }

        // Get current user plan
        const user = await User.findById(userId).select('plan');
        if (!user) {
            return res.status(404).json({
                status: false,
                message: "User not found"
            });
        }

        // Check if upgrading to same plan
        if (user.plan === newPlan.planName) {
            return res.status(400).json({
                status: false,
                message: "You are already on this plan"
            });
        }

        // Get current active subscription
        const currentSubscription = await purchasedPlans.findOne({
            userId,
            status: 'active',
            expiryDate: { $gt: new Date() }
        });

        // Calculate new expiry date (extend current or start new)
        const now = new Date();
        let expiryDate;

        if (currentSubscription) {
            // Extend current subscription
            const currentExpiry = new Date(currentSubscription.expiryDate);
            if (planType === 'monthly') {
                expiryDate = new Date(currentExpiry);
                expiryDate.setMonth(expiryDate.getMonth() + 1);
            } else if (planType === 'yearly') {
                expiryDate = new Date(currentExpiry);
                expiryDate.setFullYear(expiryDate.getFullYear() + 1);
            } else {
                expiryDate = new Date('2099-12-31');
            }
        } else {
            // Start new subscription
            if (planType === 'monthly') {
                expiryDate = new Date(now);
                expiryDate.setMonth(expiryDate.getMonth() + 1);
            } else if (planType === 'yearly') {
                expiryDate = new Date(now);
                expiryDate.setFullYear(expiryDate.getFullYear() + 1);
            } else {
                expiryDate = new Date('2099-12-31');
            }
        }

        // Cancel current subscription if exists
        if (currentSubscription) {
            await purchasedPlans.findByIdAndUpdate(currentSubscription._id, {
                status: 'cancelled',
                cancelledAt: new Date()
            });
        }

        // Create new purchase record
        const purchase = new purchasedPlans({
            planId: newPlan._id,
            userId,
            planName: newPlan.planName,
            planType,
            expiryDate,
            paymentId,
            amount: newPlan.planPrice,
            benefits: newPlan.features,
            status: 'active',
            upgradeFrom: currentSubscription ? currentSubscription.planName : user.plan
        });

        await purchase.save();

        // Update user's plan
        await User.findByIdAndUpdate(userId, {
            plan: newPlan.planName,
            $push: {
                buyingHistory: {
                    plan: newPlan._id,
                    boughtHistoryDate: new Date()
                }
            }
        });

        const limits = getUsageLimitsFromPlan(newPlan);
        await User.findByIdAndUpdate(userId, {
            remainingLikes: limits.dailyLikes,
            remainingSuperLikes: limits.dailySuperLikes,
        });

        return res.status(200).json({
            status: true,
            message: `Successfully upgraded to ${newPlan.planName.charAt(0).toUpperCase() + newPlan.planName.slice(1)} plan`,
            upgrade: {
                from: currentSubscription ? currentSubscription.planName : user.plan,
                to: newPlan.planName,
                newExpiryDate: expiryDate,
                features: newPlan.features
            }
        });

    } catch (error) {
        console.error("Upgrade plan error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to upgrade plan",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

/**
 * Cancel user's current subscription
 * @route POST /api/user/cancel-subscription
 * @access Private
 */
export const cancelSubscription = async (req, res) => {
    try {
        const userId = req.user.userId || req.user.id;

        // Find active subscription
        const activeSubscription = await purchasedPlans.findOne({
            userId,
            status: 'active',
            expiryDate: { $gt: new Date() }
        });

        if (!activeSubscription) {
            return res.status(404).json({
                status: false,
                message: "No active subscription found"
            });
        }

        // Cancel subscription
        await purchasedPlans.findByIdAndUpdate(activeSubscription._id, {
            status: 'cancelled',
            cancelledAt: new Date()
        });

        // Note: User keeps their current plan until expiry
        // They will be downgraded to free plan when subscription expires

        return res.status(200).json({
            status: true,
            message: "Subscription cancelled successfully",
            cancellation: {
                planName: activeSubscription.planName,
                expiryDate: activeSubscription.expiryDate,
                cancelledAt: new Date()
            }
        });

    } catch (error) {
        console.error("Cancel subscription error:", error);
        return res.status(500).json({
            status: false,
            message: "Failed to cancel subscription",
            error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
        });
    }
};

// ==================== UTILITY FUNCTIONS ====================

/**
 * Get plan description based on plan name
 */
const getPlanDescription = (planName) => {
    const descriptions = {
        free: "Perfect for getting started with basic dating features",
        premium: "Enhanced experience with premium features and unlimited swipes",
        gold: "Ultimate dating experience with all features and priority support"
    };
    return descriptions[planName] || "Comprehensive dating plan with advanced features";
};

/**
 * Get plan usage limits
 */
const getPlanLimits = (planName) => {
    const limits = {
        free: {
            dailyLikes: 10,
            dailySuperLikes: 1,
            unlimitedSwipes: false,
            rewindAllowed: false
        },
        premium: {
            dailyLikes: 50,
            dailySuperLikes: 5,
            unlimitedSwipes: true,
            rewindAllowed: false
        },
        gold: {
            dailyLikes: 20,
            dailySuperLikes: 3,
            unlimitedSwipes: true,
            rewindAllowed: true
        }
    };
    return limits[planName] || limits.free;
};

// Export helper for tests
export { getPlanLimits };

