import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  discountType: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: true
  },
  discountValue: {
    type: Number,
    required: true,
    min: 0
  },
  maxDiscount: {
    type: Number,
    min: 0,
    default: null // only for percentage discounts
  },
  minPurchase: {
    type: Number,
    min: 0,
    default: 0
  },
  applicablePlans: [{
    type: String,
    enum: ['free', 'premium', 'gold', 'all'],
    default: ['all']
  }],
  usageLimit: {
    type: Number,
    min: 1,
    default: null // null means unlimited
  },
  usedCount: {
    type: Number,
    default: 0,
    min: 0
  },
  perUserLimit: {
    type: Number,
    min: 1,
    default: 1
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  endDate: {
    type: Date,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Staff',
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for better performance
couponSchema.index({ isActive: 1, endDate: 1 });
couponSchema.index({ applicablePlans: 1 });

// Pre-save middleware
couponSchema.pre('save', function(next) {
  this.updatedAt = new Date();

  // Validate discount value based on type
  if (this.discountType === 'percentage' && this.discountValue > 100) {
    return next(new Error('Percentage discount cannot exceed 100%'));
  }

  next();
});

// Virtual for checking if coupon is expired
couponSchema.virtual('isExpired').get(function() {
  return new Date() > this.endDate;
});

// Virtual for checking if coupon is available
couponSchema.virtual('isAvailable').get(function() {
  return this.isActive &&
         !this.isExpired &&
         (this.usageLimit === null || this.usedCount < this.usageLimit);
});

// Method to check if coupon can be applied
couponSchema.methods.canApply = function(userId, planName, purchaseAmount) {
  // Check if coupon is available
  if (!this.isAvailable) {
    return { canApply: false, reason: 'Coupon is not available' };
  }

  // Check plan applicability
  if (!this.applicablePlans.includes('all') && !this.applicablePlans.includes(planName)) {
    return { canApply: false, reason: 'Coupon not applicable for this plan' };
  }

  // Check minimum purchase amount
  if (purchaseAmount < this.minPurchase) {
    return {
      canApply: false,
      reason: `Minimum purchase amount is ₹${this.minPurchase}`
    };
  }

  return { canApply: true };
};

// Method to calculate discount amount
couponSchema.methods.calculateDiscount = function(purchaseAmount) {
  let discount = 0;

  if (this.discountType === 'percentage') {
    discount = (purchaseAmount * this.discountValue) / 100;
    if (this.maxDiscount && discount > this.maxDiscount) {
      discount = this.maxDiscount;
    }
  } else if (this.discountType === 'fixed') {
    discount = Math.min(this.discountValue, purchaseAmount);
  }

  return Math.round(discount * 100) / 100; // Round to 2 decimal places
};

const Coupon = mongoose.model('Coupon', couponSchema);

export default Coupon;