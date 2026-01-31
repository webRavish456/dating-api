import mongoose from "mongoose";

const planSchema = new mongoose.Schema({
    planName: {
        type: String,
        required: true,
        enum: ['free', 'premium', 'gold']
    },
    planPrice: {
        type: Number,
        default: 0
    },
    planType: {
        type: String,
        enum: ['monthly', 'yearly', 'lifetime'],
        default: 'monthly'
    },
    planDetail: {
        type: [String],
        default: []
    },
    features: {
        dailyLikes: { type: Number, default: 10 },
        dailySuperLikes: { type: Number, default: 1 },
        unlimitedSwipes: { type: Boolean, default: false },
        rewindAllowed: { type: Boolean, default: false },
        seeWhoLiked: { type: Boolean, default: false },
        premiumFilters: { type: Boolean, default: false },
        boostProfile: { type: Boolean, default: false },
        readReceipts: { type: Boolean, default: false },
        prioritySupport: { type: Boolean, default: false },
        advancedAnalytics: { type: Boolean, default: false }
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

const Plans = mongoose.model("plans", planSchema);

export default Plans;