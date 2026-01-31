import mongoose from "mongoose";
import User from "../user.js";
import Plans from "./plansDetails.js";

const planPurchasedSchema = new mongoose.Schema({
    planId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "plans",
        required: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    planName: {
        type: String,
        enum: ['free', 'premium', 'gold'],
        required: true
    },
    planType: {
        type: String,
        enum: ['monthly', 'yearly', 'lifetime'],
        default: 'monthly'
    },
    purchaseDate: {
        type: Date,
        default: Date.now
    },
    expiryDate: {
        type: Date,
        required: true
    },
    paymentId: {
        type: String,
        required: true
    },
    amount: {
        type: Number,
        required: true
    },
    currency: {
        type: String,
        default: 'INR'
    },
    status: {
        type: String,
        enum: ['active', 'expired', 'cancelled'],
        default: 'active'
    },
    benefits: {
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
    }
}, { timestamps: true });

planPurchasedSchema.index({ userId: 1, status: 1 });
planPurchasedSchema.index({ expiryDate: 1 });

const purchasedPlans = mongoose.model("purchasedPlans", planPurchasedSchema);

export default purchasedPlans;
