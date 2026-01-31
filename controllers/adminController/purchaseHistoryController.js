import purchasedPlans from '../../models/Plans/planPurchase.js';
import CouponUsage from '../../models/couponUsage.js';
import User from '../../models/user.js';
import { getRazorpayInstance } from '../../utility/settingsService.js';


export const getPurchaseHistory = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      planName,
      planType,
      paymentMethod = 'razorpay',
      startDate,
      endDate,
      minAmount,
      maxAmount,
      search,
      sortBy = 'purchaseDate',
      sortOrder = 'desc'
    } = req.query;

    const filter = {};

    if (status) {
      if (status === 'active') {
        filter.status = 'active';
        filter.expiryDate = { $gt: new Date() };
      } else if (status === 'expired') {
        filter.status = 'active';
        filter.expiryDate = { $lt: new Date() };
      } else {
        filter.status = status;
      }
    }

    if (planName) filter.planName = planName;
    if (planType) filter.planType = planType;

    if (minAmount || maxAmount) {
      filter.amount = {};
      if (minAmount) filter.amount.$gte = parseFloat(minAmount);
      if (maxAmount) filter.amount.$lte = parseFloat(maxAmount);
    }

    if (startDate || endDate) {
      filter.purchaseDate = {};
      if (startDate) filter.purchaseDate.$gte = new Date(startDate);
      if (endDate) filter.purchaseDate.$lte = new Date(endDate);
    }

    if (search) {
      const users = await User.find({
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } }
        ]
      }).select('_id');

      filter.userId = { $in: users.map(user => user._id) };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const purchases = await purchasedPlans
      .find(filter)
      .populate('userId', 'name email mobile')
      .populate('planId', 'planName features')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit));

    const total = await purchasedPlans.countDocuments(filter);

    const stats = await purchasedPlans.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalPurchases: { $sum: 1 },
          totalRevenue: {
            $sum: {
              $cond: [
                { $ne: ['$status', 'refunded'] },
                '$amount',
                0
              ]
            }
          },
          averageOrderValue: { $avg: '$amount' },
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
          }
        }
      }
    ]);

    const summary = stats[0] || {
      totalPurchases: 0,
      totalRevenue: 0,
      averageOrderValue: 0,
      activeSubscriptions: 0
    };

    const formattedPurchases = await Promise.all(
      purchases.map(async (purchase) => {
        const couponUsage = await CouponUsage.findOne({
          purchaseId: purchase._id
        }).populate('couponId', 'code discountType discountValue');

        const user = purchase.userId ? {
          id: purchase.userId._id,
          name: purchase.userId.name,
          email: purchase.userId.email,
          mobile: purchase.userId.mobile
        } : null;

        const plan = {
          id: purchase.planId ? purchase.planId._id : null,
          name: purchase.planName || (purchase.planId ? purchase.planId.planName : '—'),
          type: purchase.planType,
          features: purchase.benefits || (purchase.planId ? purchase.planId.features : {})
        };

        const coupon = couponUsage && couponUsage.couponId ? {
          code: couponUsage.couponId.code,
          discountType: couponUsage.couponId.discountType,
          discountValue: couponUsage.couponId.discountValue,
          discountAmount: couponUsage.discountAmount
        } : null;

        const purchasedAt = purchase.purchaseDate || purchase.createdAt || null;
        const expiresAt = purchase.expiryDate || null;

        return {
          id: purchase._id,
          user,
          plan,
          payment: {
            id: purchase.paymentId,
            amount: purchase.amount,
            currency: purchase.currency,
            method: paymentMethod
          },
          coupon,
          dates: {
            purchased: purchasedAt,
            expires: expiresAt
          },
          status: purchase.status,
          daysRemaining: (purchase.status === 'active' && expiresAt) ?
            Math.max(0, Math.ceil((new Date(expiresAt) - new Date()) / (1000 * 60 * 60 * 24))) : 0
        };
      })
    );

    res.status(200).json({
      status: true,
      message: 'Purchase history retrieved successfully',
      data: {
        purchases: formattedPurchases,
        summary,
        filters: {
          status,
          planName,
          planType,
          dateRange: { startDate, endDate },
          amountRange: { minAmount, maxAmount },
          search
        }
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching purchase history',
      error: error.message
    });
  }
};


export const getPurchaseAnalytics = async (req, res) => {
  try {
    const { period = 'monthly', days = 365 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const revenueTrends = await purchasedPlans.aggregate([
      {
        $match: {
          purchaseDate: { $gte: startDate },
          status: { $ne: 'refunded' }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$purchaseDate' },
            month: period === 'monthly' ? { $month: '$purchaseDate' } : undefined,
            week: period === 'weekly' ? { $week: '$purchaseDate' } : undefined,
            day: period === 'daily' ? { $dayOfMonth: '$purchaseDate' } : undefined
          },
          revenue: { $sum: '$amount' },
          purchases: { $sum: 1 },
          uniqueUsers: { $addToSet: '$userId' }
        }
      },
      {
        $project: {
          period: {
            $concat: [
              { $toString: '$_id.year' },
              period === 'monthly' ? { $concat: ['-', { $toString: '$_id.month' }] } :
              period === 'weekly' ? { $concat: ['-W', { $toString: '$_id.week' }] } :
              { $concat: ['-', { $toString: '$_id.month' }, '-', { $toString: '$_id.day' }] }
            ]
          },
          revenue: 1,
          purchases: 1,
          uniqueUsers: { $size: '$uniqueUsers' }
        }
      },
      { $sort: { period: 1 } }
    ]);

    const planPerformance = await purchasedPlans.aggregate([
      {
        $match: {
          purchaseDate: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$planName',
          totalPurchases: { $sum: 1 },
          totalRevenue: { $sum: '$amount' },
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
          }
        }
      },
      {
        $project: {
          planName: '$_id',
          totalPurchases: 1,
          totalRevenue: 1,
          activeSubscriptions: 1,
          averageRevenue: { $divide: ['$totalRevenue', '$totalPurchases'] }
        }
      },
      { $sort: { totalRevenue: -1 } }
    ]);

    const paymentMethods = await purchasedPlans.aggregate([
      {
        $match: {
          purchaseDate: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: null,
          razorpay: {
            $sum: { $cond: [{ $regexMatch: { input: '$paymentId', regex: '^pay_' } }, 1, 0] }
          },
          stripe: {
            $sum: { $cond: [{ $regexMatch: { input: '$paymentId', regex: '^pi_' } }, 1, 0] }
          },
          other: {
            $sum: { $cond: [
              {
                $and: [
                  { $not: { $regexMatch: { input: '$paymentId', regex: '^pay_' } } },
                  { $not: { $regexMatch: { input: '$paymentId', regex: '^pi_' } } }
                ]
              },
              1,
              0
            ]}
          }
        }
      }
    ]);

    const overallStats = await purchasedPlans.aggregate([
      {
        $match: {
          purchaseDate: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: null,
          totalPurchases: { $sum: 1 },
          totalRevenue: {
            $sum: {
              $cond: [
                { $ne: ['$status', 'refunded'] },
                '$amount',
                0
              ]
            }
          },
          refundedAmount: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'refunded'] },
                '$amount',
                0
              ]
            }
          },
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
          churnedSubscriptions: {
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
          }
        }
      }
    ]);

    const stats = overallStats[0] || {
      totalPurchases: 0,
      totalRevenue: 0,
      refundedAmount: 0,
      activeSubscriptions: 0,
      churnedSubscriptions: 0
    };

    res.status(200).json({
      status: true,
      message: 'Purchase analytics retrieved successfully',
      data: {
        overview: {
          totalPurchases: stats.totalPurchases,
          totalRevenue: stats.totalRevenue,
          netRevenue: stats.totalRevenue - stats.refundedAmount,
          refundedAmount: stats.refundedAmount,
          activeSubscriptions: stats.activeSubscriptions,
          churnedSubscriptions: stats.churnedSubscriptions,
          averageOrderValue: stats.totalPurchases > 0 ? stats.totalRevenue / stats.totalPurchases : 0,
          churnRate: stats.totalPurchases > 0 ? (stats.churnedSubscriptions / stats.totalPurchases) * 100 : 0
        },
        trends: {
          period,
          data: revenueTrends
        },
        planPerformance,
        paymentMethods: paymentMethods[0] || { razorpay: 0, stripe: 0, other: 0 }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching purchase analytics',
      error: error.message
    });
  }
};


export const getPurchaseDetails = async (req, res) => {
  try {
    const { purchaseId } = req.params;

    const purchase = await purchasedPlans
      .findById(purchaseId)
      .populate('userId', 'name email mobile')
      .populate('planId', 'planName features');

    if (!purchase) {
      return res.status(404).json({
        status: false,
        message: 'Purchase not found'
      });
    }

    const couponUsage = await CouponUsage.findOne({
      purchaseId: purchase._id
    }).populate('couponId', 'code description discountType discountValue');

    let paymentDetails = null;
    try {
      if (purchase.paymentId && purchase.paymentId.startsWith('pay_')) {
        const razorpay = await getRazorpayInstance();
        if (razorpay) {
          paymentDetails = await razorpay.payments.fetch(purchase.paymentId);
        }
      }
    } catch (error) {
      console.log('Could not fetch payment details from gateway:', error.message);
    }

    res.status(200).json({
      status: true,
      message: 'Purchase details retrieved successfully',
      data: {
        id: purchase._id,
        user: {
          id: purchase.userId._id,
          name: purchase.userId.name,
          email: purchase.userId.email,
          mobile: purchase.userId.mobile
        },
        plan: {
          id: purchase.planId._id,
          name: purchase.planName,
          type: purchase.planType,
          features: purchase.benefits || purchase.planId?.features
        },
        payment: {
          id: purchase.paymentId,
          amount: purchase.amount,
          currency: purchase.currency,
          gatewayDetails: paymentDetails
        },
        coupon: couponUsage ? {
          code: couponUsage.couponId.code,
          description: couponUsage.couponId.description,
          discountType: couponUsage.couponId.discountType,
          discountValue: couponUsage.couponId.discountValue,
          discountAmount: couponUsage.discountAmount,
          originalAmount: couponUsage.originalAmount,
          finalAmount: couponUsage.finalAmount
        } : null,
        dates: {
          purchased: purchase.purchaseDate,
          expires: purchase.expiryDate,
          cancelled: purchase.cancelledAt
        },
        status: purchase.status,
        refund: purchase.status === 'refunded' ? {
          amount: purchase.refundAmount,
          date: purchase.refundedAt,
          id: purchase.refundId
        } : null
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching purchase details',
      error: error.message
    });
  }
};