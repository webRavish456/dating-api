import Coupon from '../../models/coupon.js';
import CouponUsage from '../../models/couponUsage.js';
import purchasedPlans from '../../models/Plans/planPurchase.js';
import Staff from '../../models/staff.js';
import User from '../../models/user.js';


export const getAllCoupons = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      search
    } = req.query;

    const filter = {};

    if (status) {
      switch (status) {
        case 'active':
          filter.isActive = true;
          filter.endDate = { $gt: new Date() };
          break;
        case 'expired':
          filter.endDate = { $lt: new Date() };
          break;
        case 'inactive':
          filter.isActive = false;
          break;
      }
    }

    if (search) {
      filter.$or = [
        { code: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const coupons = await Coupon.find(filter)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Coupon.countDocuments(filter);

    const couponsWithStats = await Promise.all(
      coupons.map(async (coupon) => {
        const usageStats = await CouponUsage.aggregate([
          { $match: { couponId: coupon._id } },
          {
            $group: {
              _id: null,
              totalUsed: { $sum: 1 },
              totalDiscount: { $sum: '$discountAmount' },
              uniqueUsers: { $addToSet: '$userId' }
            }
          }
        ]);

        const stats = usageStats[0] || {
          totalUsed: 0,
          totalDiscount: 0,
          uniqueUsers: []
        };

        return {
          id: coupon._id,
          code: coupon.code,
          description: coupon.description,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          maxDiscount: coupon.maxDiscount,
          minPurchase: coupon.minPurchase,
          applicablePlans: coupon.applicablePlans,
          usageLimit: coupon.usageLimit,
          usedCount: coupon.usedCount,
          perUserLimit: coupon.perUserLimit,
          startDate: coupon.startDate,
          endDate: coupon.endDate,
          isActive: coupon.isActive,
          isExpired: coupon.isExpired,
          isAvailable: coupon.isAvailable,
          createdBy: {
            id: coupon.createdBy._id,
            name: coupon.createdBy.name,
            email: coupon.createdBy.email
          },
          statistics: {
            totalUsed: stats.totalUsed,
            totalDiscount: stats.totalDiscount,
            uniqueUsers: stats.uniqueUsers.length
          },
          createdAt: coupon.createdAt,
          updatedAt: coupon.updatedAt
        };
      })
    );

    res.status(200).json({
      status: true,
      message: 'Coupons retrieved successfully',
      data: couponsWithStats,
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
      message: 'Error fetching coupons',
      error: error.message
    });
  }
};


export const createCoupon = async (req, res) => {
  try {
    const {
      code,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minPurchase = 0,
      applicablePlans = ['all'],
      usageLimit,
      perUserLimit = 1,
      startDate = new Date(),
      endDate
    } = req.body;

    if (!code || !description || !discountType || !discountValue || !endDate) {
      return res.status(400).json({
        status: false,
        message: 'Code, description, discountType, discountValue, and endDate are required'
      });
    }

    if (!['percentage', 'fixed'].includes(discountType)) {
      return res.status(400).json({
        status: false,
        message: 'Discount type must be either "percentage" or "fixed"'
      });
    }

    if (discountType === 'percentage' && discountValue > 100) {
      return res.status(400).json({
        status: false,
        message: 'Percentage discount cannot exceed 100%'
      });
    }

    const validPlans = ['free', 'premium', 'gold', 'all'];
    const invalidPlans = applicablePlans.filter(plan => !validPlans.includes(plan));
    if (invalidPlans.length > 0) {
      return res.status(400).json({
        status: false,
        message: `Invalid plans: ${invalidPlans.join(', ')}. Valid plans are: ${validPlans.join(', ')}`
      });
    }

    // ensure authenticated admin/staff exists and use their id as creator
    const creatorId = req.user?.id || req.user?.userId;
    if (!creatorId) {
      return res.status(401).json({ status: false, message: 'Unauthorized. Admin authentication required to create coupons.' });
    }

    // verify creator exists (prefer Staff, fall back to User)
    const staffDoc = await Staff.findById(creatorId).select('_id name email');
    const userDoc = staffDoc ? staffDoc : await User.findById(creatorId).select('_id name email');

    if (!userDoc) {
      return res.status(400).json({ status: false, message: 'Creator not found. Ensure the authenticated account exists.' });
    }

    const coupon = new Coupon({
      code: code.toUpperCase(),
      description,
      discountType,
      discountValue,
      maxDiscount,
      minPurchase,
      applicablePlans,
      usageLimit,
      perUserLimit,
      startDate,
      endDate,
      createdBy: creatorId
    });

    await coupon.save();
    await coupon.populate('createdBy', 'name email');

    res.status(201).json({
      status: true,
      message: 'Coupon created successfully',
      data: coupon
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        status: false,
        message: 'Coupon code already exists'
      });
    }

    res.status(500).json({
      status: false,
      message: 'Error creating coupon',
      error: error.message
    });
  }
};


export const updateCoupon = async (req, res) => {
  try {
    const { couponId } = req.params;
    const updateData = req.body;

    console.log('=== UPDATE COUPON REQUEST ===');
    console.log('CouponId param:', couponId);
    console.log('Update data received:', updateData);

    // validate couponId
    if (!couponId) {
      return res.status(400).json({
        status: false,
        message: 'Coupon ID is required'
      });
    }

    // remove fields that shouldn't be updated
    delete updateData.createdAt;
    delete updateData.usedCount;
    delete updateData.code;
    delete updateData._id;
    delete updateData.id;

    // validate applicablePlans
    if (updateData.applicablePlans) {
      const validPlans = ['free', 'premium', 'gold', 'all'];
      
      // if it's a string, convert to array
      if (typeof updateData.applicablePlans === 'string') {
        updateData.applicablePlans = updateData.applicablePlans.split(',').map(p => p.trim());
      }
      
      const invalidPlans = updateData.applicablePlans.filter(plan => !validPlans.includes(plan));
      if (invalidPlans.length > 0) {
        return res.status(400).json({
          status: false,
          message: `Invalid plans: ${invalidPlans.join(', ')}. Valid plans are: ${validPlans.join(', ')}`
        });
      }
    }

    // validate percentage discount
    if (updateData.discountType === 'percentage' && updateData.discountValue > 100) {
      return res.status(400).json({
        status: false,
        message: 'Percentage discount cannot exceed 100%'
      });
    }

    // validate endDate is provided and valid
    if (updateData.endDate) {
      const endDate = new Date(updateData.endDate);
      if (isNaN(endDate.getTime())) {
        return res.status(400).json({
          status: false,
          message: 'Invalid End Date format'
        });
      }
    }

    // validate startDate if provided
    if (updateData.startDate) {
      const startDate = new Date(updateData.startDate);
      if (isNaN(startDate.getTime())) {
        return res.status(400).json({
          status: false,
          message: 'Invalid Start Date format'
        });
      }
    }

    // convert numeric strings to numbers
    if (updateData.discountValue !== undefined) {
      updateData.discountValue = Number(updateData.discountValue);
    }
    if (updateData.maxDiscount !== undefined) {
      updateData.maxDiscount = updateData.maxDiscount ? Number(updateData.maxDiscount) : null;
    }
    if (updateData.minPurchase !== undefined) {
      updateData.minPurchase = Number(updateData.minPurchase);
    }
    if (updateData.usageLimit !== undefined) {
      updateData.usageLimit = updateData.usageLimit ? Number(updateData.usageLimit) : null;
    }
    if (updateData.perUserLimit !== undefined) {
      updateData.perUserLimit = Number(updateData.perUserLimit);
    }

    console.log('Final update data:', updateData);

    const coupon = await Coupon.findByIdAndUpdate(
      couponId,
      { ...updateData, updatedAt: new Date() },
      { new: true, runValidators: true }
    ).populate('createdBy', 'name email');

    if (!coupon) {
      console.log('Coupon not found with ID:', couponId);
      return res.status(404).json({
        status: false,
        message: 'Coupon not found'
      });
    }

    console.log('Coupon updated successfully:', coupon._id);

    res.status(200).json({
      status: true,
      message: 'Coupon updated successfully',
      data: coupon
    });
  } catch (error) {
    console.error('=== UPDATE COUPON ERROR ===');
    console.error('Error:', error);
    res.status(500).json({
      status: false,
      message: error.message || 'Error updating coupon',
      error: error.message
    });
  }
};


export const deleteCoupon = async (req, res) => {
  try {
    const { couponId } = req.params;

    const usageCount = await CouponUsage.countDocuments({ couponId });

    if (usageCount > 0) {
      return res.status(400).json({
        status: false,
        message: `Cannot delete coupon that has been used ${usageCount} times. Deactivate it instead.`
      });
    }

    const coupon = await Coupon.findByIdAndDelete(couponId);

    if (!coupon) {
      return res.status(404).json({
        status: false,
        message: 'Coupon not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Coupon deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error deleting coupon',
      error: error.message
    });
  }
};


export const getCouponUsage = async (req, res) => {
  try {
    const { couponId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const coupon = await Coupon.findById(couponId);
    if (!coupon) {
      return res.status(404).json({
        status: false,
        message: 'Coupon not found'
      });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const usageRecords = await CouponUsage
      .find({ couponId })
      .populate('userId', 'name email')
      .populate('purchaseId', 'planName amount purchaseDate')
      .sort({ usedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await CouponUsage.countDocuments({ couponId });

    res.status(200).json({
      status: true,
      message: 'Coupon usage retrieved successfully',
      data: {
        coupon: {
          id: coupon._id,
          code: coupon.code,
          description: coupon.description
        },
        usage: usageRecords.map(record => ({
          id: record._id,
          user: {
            id: record.userId._id,
            name: record.userId.name,
            email: record.userId.email
          },
          purchase: {
            id: record.purchaseId._id,
            planName: record.purchaseId.planName,
            amount: record.purchaseId.amount,
            purchaseDate: record.purchaseId.purchaseDate
          },
          discountAmount: record.discountAmount,
          originalAmount: record.originalAmount,
          finalAmount: record.finalAmount,
          usedAt: record.usedAt
        })),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching coupon usage',
      error: error.message
    });
  }
};


export const getCouponAnalytics = async (req, res) => {
  try {
    const totalCoupons = await Coupon.countDocuments();
    const activeCoupons = await Coupon.countDocuments({
      isActive: true,
      endDate: { $gt: new Date() }
    });
    const expiredCoupons = await Coupon.countDocuments({
      endDate: { $lt: new Date() }
    });

    const usageStats = await CouponUsage.aggregate([
      {
        $group: {
          _id: null,
          totalUsage: { $sum: 1 },
          totalDiscount: { $sum: '$discountAmount' },
          averageDiscount: { $avg: '$discountAmount' },
          uniqueUsers: { $addToSet: '$userId' }
        }
      }
    ]);

    const monthlyUsage = await CouponUsage.aggregate([
      {
        $match: {
          usedAt: { $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$usedAt' },
            month: { $month: '$usedAt' }
          },
          count: { $sum: 1 },
          totalDiscount: { $sum: '$discountAmount' }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      }
    ]);

    const topCoupons = await CouponUsage.aggregate([
      {
        $group: {
          _id: '$couponId',
          usageCount: { $sum: 1 },
          totalDiscount: { $sum: '$discountAmount' }
        }
      },
      {
        $lookup: {
          from: 'coupons',
          localField: '_id',
          foreignField: '_id',
          as: 'coupon'
        }
      },
      {
        $unwind: '$coupon'
      },
      {
        $project: {
          code: '$coupon.code',
          description: '$coupon.description',
          usageCount: 1,
          totalDiscount: 1,
          averageDiscount: { $divide: ['$totalDiscount', '$usageCount'] }
        }
      },
      {
        $sort: { usageCount: -1 }
      },
      {
        $limit: 10
      }
    ]);

    const stats = usageStats[0] || {
      totalUsage: 0,
      totalDiscount: 0,
      averageDiscount: 0,
      uniqueUsers: []
    };

    res.status(200).json({
      status: true,
      message: 'Coupon analytics retrieved successfully',
      data: {
        overview: {
          totalCoupons,
          activeCoupons,
          expiredCoupons,
          totalUsage: stats.totalUsage,
          totalDiscount: stats.totalDiscount,
          averageDiscount: stats.averageDiscount,
          uniqueUsers: stats.uniqueUsers.length
        },
        trends: {
          monthly: monthlyUsage.map(item => ({
            month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
            usage: item.count,
            discount: item.totalDiscount
          }))
        },
        topCoupons
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching coupon analytics',
      error: error.message
    });
  }
};