/**
 * Plan service – single source for effective plan features and usage limits.
 * Keeps plan definitions (Plans collection) separate from user usage (User.remainingLikes, etc.).
 */

import Plans from "../models/Plans/plansDetails.js";
import purchasedPlans from "../models/Plans/planPurchase.js";
import User from "../models/user.js";

/** Fallback limits when plan doc is missing (e.g. free default) */
const FALLBACK_LIMITS = {
  free: { dailyLikes: 10, dailySuperLikes: 1, unlimitedSwipes: false, rewindAllowed: false },
  premium: { dailyLikes: 50, dailySuperLikes: 5, unlimitedSwipes: true, rewindAllowed: false },
  gold: { dailyLikes: 20, dailySuperLikes: 3, unlimitedSwipes: true, rewindAllowed: true },
};

/**
 * Get effective plan features for a user (subscription overrides base plan).
 * @param {string} userId - User ID
 * @returns {Promise<{ dailyLikes: number, dailySuperLikes: number, unlimitedSwipes: boolean, rewindAllowed: boolean }>}
 */
export async function getEffectivePlanFeatures(userId) {
  const user = await User.findById(userId).select("plan").lean();
  if (!user) return FALLBACK_LIMITS.free;

  const planName = (user.plan || "free").toLowerCase();
  const activeSubscription = await purchasedPlans
    .findOne({
      userId,
      status: "active",
      expiryDate: { $gt: new Date() },
    })
    .populate("planId", "planName features")
    .lean();

  const fromSubscription =
    activeSubscription?.benefits || activeSubscription?.planId?.features;
  const planDoc = await Plans.findOne({ planName }).lean();
  const fromPlan = planDoc?.features || FALLBACK_LIMITS[planName] || FALLBACK_LIMITS.free;

  const merged = {
    dailyLikes: fromSubscription?.dailyLikes ?? fromPlan.dailyLikes ?? FALLBACK_LIMITS.free.dailyLikes,
    dailySuperLikes: fromSubscription?.dailySuperLikes ?? fromPlan.dailySuperLikes ?? FALLBACK_LIMITS.free.dailySuperLikes,
    unlimitedSwipes: fromSubscription?.unlimitedSwipes ?? fromPlan.unlimitedSwipes ?? false,
    rewindAllowed: fromSubscription?.rewindAllowed ?? fromPlan.rewindAllowed ?? false,
  };

  return merged;
}

/**
 * Get usage limits for a plan document (for initializing/resetting user counters).
 * @param {Object} planDoc - Plan document with .features
 * @returns {{ dailyLikes: number, dailySuperLikes: number }}
 */
export function getUsageLimitsFromPlan(planDoc) {
  if (!planDoc?.features) {
    const name = (planDoc?.planName || "free").toLowerCase();
    const fallback = FALLBACK_LIMITS[name] || FALLBACK_LIMITS.free;
    return { dailyLikes: fallback.dailyLikes, dailySuperLikes: fallback.dailySuperLikes };
  }
  const f = planDoc.features;
  return {
    dailyLikes: f.dailyLikes ?? FALLBACK_LIMITS.free.dailyLikes,
    dailySuperLikes: f.dailySuperLikes ?? FALLBACK_LIMITS.free.dailySuperLikes,
  };
}

/**
 * Get Free plan limits from DB for new user signup.
 * @returns {Promise<{ dailyLikes: number, dailySuperLikes: number }>}
 */
export async function getFreePlanUsageLimits() {
  const freePlan = await Plans.findOne({ planName: "free" }).lean();
  return getUsageLimitsFromPlan(freePlan);
}

export { FALLBACK_LIMITS };
