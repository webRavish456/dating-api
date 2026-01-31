import Plans from '../../models/Plans/plansDetails.js';
import purchasedPlans from '../../models/Plans/planPurchase.js';
import User from '../../models/user.js';

export const getAllPlans = async (req, res) => {
  try {
    const plans = await Plans.find({})
      .sort({ planPrice: 1 });

    const plansWithStats = await Promise.all(
      plans.map(async (plan) => {
        const totalPurchases = await purchasedPlans.countDocuments({
          planId: plan._id
        });

        const activeSubscriptions = await purchasedPlans.countDocuments({
          planId: plan._id,
          status: 'active',
          expiryDate: { $gt: new Date() }
        });

        const totalRevenue = await purchasedPlans.aggregate([
          { $match: { planId: plan._id, status: { $ne: 'refunded' } } },
          { $group: { _id: null, total: { $sum: '$amount' } } }
        ]);

        return {
          id: plan._id,
          name: plan.planName,
          price: plan.planPrice,
          type: plan.planType,
          features: plan.features,
          isActive: plan.isActive,
          statistics: {
            totalPurchases,
            activeSubscriptions,
            totalRevenue: totalRevenue[0]?.total || 0
          },
          createdAt: plan.createdAt,
          updatedAt: plan.updatedAt
        };
      })
    );

    res.status(200).json({
      status: true,
      message: 'All plans retrieved successfully',
      data: plansWithStats
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching plans',
      error: error.message
    });
  }
};

export const createPlan = async (req, res) => {
  try {
    let {
      planName,
      planPrice,
      planType = 'monthly',
      features,
      isActive = true
    } = req.body;

    if (!planName || !features) {
      return res.status(400).json({
        status: false,
        message: 'Plan name and features are required'
      });
    }

    planName = String(planName).toLowerCase();

    const validPlanNames = ['free', 'premium', 'gold'];
    if (!validPlanNames.includes(planName)) {
      return res.status(400).json({
        status: false,
        message: 'Invalid plan name. Must be free, premium, or gold'
      });
    }

    // enforce rules for free plan
    if (planName === 'free') {
      planPrice = 0;
      planType = 'lifetime';
    } else {
      planPrice = Number(planPrice) || 0;
      if (isNaN(planPrice) || planPrice < 0) {
        return res.status(400).json({ status: false, message: 'Price must be a non-negative number' });
      }
    }

    const existingPlan = await Plans.findOne({ planName });

    if (existingPlan) {
      return res.status(400).json({
        status: false,
        message: 'Plan with this name already exists'
      });
    }

    // normalize features with defaults to avoid missing properties
    const defaultFeatures = {
      dailyLikes: 0,
      dailySuperLikes: 0,
      unlimitedSwipes: false,
      rewindAllowed: false,
      seeWhoLiked: false,
      premiumFilters: false,
      boostProfile: false,
      readReceipts: false,
      prioritySupport: false,
      advancedAnalytics: false
    };

    features = { ...defaultFeatures, ...(features || {}) };

    const plan = new Plans({
      planName,
      planPrice,
      planType,
      features,
      isActive
    });

    await plan.save();

    res.status(201).json({
      status: true,
      message: 'Plan created successfully',
      data: plan
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error creating plan',
      error: error.message
    });
  }
};

export const updatePlan = async (req, res) => {
  try {
    const { planId } = req.params;
    const updateData = req.body;

    delete updateData.createdAt;
    delete updateData.planName; // do not allow name change

    // validate price if provided
    if (updateData.planPrice !== undefined) {
      const p = Number(updateData.planPrice);
      if (isNaN(p) || p < 0) {
        return res.status(400).json({ status: false, message: 'Price must be a non-negative number' });
      }
      updateData.planPrice = p;
    }

    // normalize features if present
    const defaultFeatures = {
      dailyLikes: 0,
      dailySuperLikes: 0,
      unlimitedSwipes: false,
      rewindAllowed: false,
      seeWhoLiked: false,
      premiumFilters: false,
      boostProfile: false,
      readReceipts: false,
      prioritySupport: false,
      advancedAnalytics: false
    };

    if (updateData.features) {
      updateData.features = { ...defaultFeatures, ...updateData.features };
    }

    // if the plan being updated is the "free" plan, enforce free rules
    const existingPlan = await Plans.findById(planId);
    if (!existingPlan) {
      return res.status(404).json({ status: false, message: 'Plan not found' });
    }

    if (String(existingPlan.planName).toLowerCase() === 'free') {
      updateData.planPrice = 0;
      updateData.planType = 'lifetime';
    }

    const plan = await Plans.findByIdAndUpdate(
      planId,
      { ...updateData, updatedAt: new Date() },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      status: true,
      message: 'Plan updated successfully',
      data: plan
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error updating plan',
      error: error.message
    });
  }
};

export const deletePlan = async (req, res) => {
  try {
    const { planId } = req.params;

    const activeSubscriptions = await purchasedPlans.countDocuments({
      planId,
      status: 'active',
      expiryDate: { $gt: new Date() }
    });

    if (activeSubscriptions > 0) {
      return res.status(400).json({
        status: false,
        message: `Cannot delete plan with ${activeSubscriptions} active subscriptions. Deactivate it instead.`
      });
    }

    const plan = await Plans.findByIdAndUpdate(
      planId,
      { isActive: false, updatedAt: new Date() },
      { new: true }
    );

    if (!plan) {
      return res.status(404).json({
        status: false,
        message: 'Plan not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Plan deactivated successfully',
      data: plan
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error deleting plan',
      error: error.message
    });
  }
};

export const getPlanAnalytics = async (req, res) => {
  try {
    const { planId } = req.params;

    const plan = await Plans.findById(planId);
    if (!plan) {
      return res.status(404).json({
        status: false,
        message: 'Plan not found'
      });
    }

    const analytics = await purchasedPlans.aggregate([
      { $match: { planId: plan._id } },
      {
        $group: {
          _id: null,
          totalPurchases: { $sum: 1 },
          activeSubscriptions: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'active'] },
                    { $gt: ['$expiryDate', new Date()] }
                  ]
                },
                1,
                0
              ]
            }
          },
          expiredSubscriptions: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'active'] },
                    { $lt: ['$expiryDate', new Date()] }
                  ]
                },
                1,
                0
              ]
            }
          },
          cancelledSubscriptions: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
          },
          refundedSubscriptions: {
            $sum: { $cond: [{ $eq: ['$status', 'refunded'] }, 1, 0] }
          },
          totalRevenue: {
            $sum: {
              $cond: [
                { $ne: ['$status', 'refunded'] },
                '$amount',
                0
              ]
            }
          },
          averageRevenue: { $avg: '$amount' },
          monthlyRevenue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gte: ['$purchaseDate', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)] },
                    { $ne: ['$status', 'refunded'] }
                  ]
                },
                '$amount',
                0
              ]
            }
          }
        }
      }
    ]);

    const recentPurchases = await purchasedPlans
      .find({ planId: plan._id })
      .populate('userId', 'name email')
      .sort({ purchaseDate: -1 })
      .limit(10)
      .select('userId planType amount purchaseDate status');

    const stats = analytics[0] || {
      totalPurchases: 0,
      activeSubscriptions: 0,
      expiredSubscriptions: 0,
      cancelledSubscriptions: 0,
      refundedSubscriptions: 0,
      totalRevenue: 0,
      averageRevenue: 0,
      monthlyRevenue: 0
    };

    res.status(200).json({
      status: true,
      message: 'Plan analytics retrieved successfully',
      data: {
        plan: {
          id: plan._id,
          name: plan.planName,
          price: plan.planPrice,
          isActive: plan.isActive
        },
        analytics: {
          ...stats,
          conversionRate: stats.totalPurchases > 0 ?
            ((stats.activeSubscriptions / stats.totalPurchases) * 100).toFixed(2) : 0,
          churnRate: (stats.totalPurchases - stats.activeSubscriptions) > 0 ?
            (((stats.expiredSubscriptions + stats.cancelledSubscriptions) / stats.totalPurchases) * 100).toFixed(2) : 0
        },
        recentPurchases: recentPurchases.map(purchase => ({
          user: {
            id: purchase.userId._id,
            name: purchase.userId.name,
            email: purchase.userId.email
          },
          planType: purchase.planType,
          amount: purchase.amount,
          purchaseDate: purchase.purchaseDate,
          status: purchase.status
        }))
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching plan analytics',
      error: error.message
    });
  }
};