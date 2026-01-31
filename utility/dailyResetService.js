import cron from 'node-cron';
import User from '../models/user.js';
import PlanPurchase from '../models/Plans/planPurchase.js';
import Plans from '../models/Plans/plansDetails.js';
import { getUsageLimitsFromPlan } from './planService.js';

const resetDailyLikes = async () => {
  try {
    console.log('Starting daily likes reset...');

    const users = await User.find({ status: 'Active' });

    let resetCount = 0;

    for (const user of users) {
      const activeSubscription = await PlanPurchase.findOne({
        userId: user._id,
        status: 'active',
        expiryDate: { $gt: new Date() }
      }).populate('planId');

      let dailyLikes = 10;
      let dailySuperLikes = 1;

      if (activeSubscription?.planId?.features) {
        dailyLikes = activeSubscription.planId.features.dailyLikes ?? 10;
        dailySuperLikes = activeSubscription.planId.features.dailySuperLikes ?? 1;
      } else {
        const planDoc = await Plans.findOne({ planName: user.plan || 'free' }).lean();
        const limits = getUsageLimitsFromPlan(planDoc);
        dailyLikes = limits.dailyLikes;
        dailySuperLikes = limits.dailySuperLikes;
      }

      const updateData = {};
      if (dailyLikes !== -1) {
        updateData.remainingLikes = dailyLikes;
      }
      if (dailySuperLikes !== -1) {
        updateData.remainingSuperLikes = dailySuperLikes;
      }

      if (Object.keys(updateData).length > 0) {
        await User.updateOne({ _id: user._id }, updateData);
        resetCount++;
      }
    }

    console.log(`Daily likes reset completed for ${resetCount} users`);

  } catch (error) {
    console.error('Error in daily likes reset:', error);
  }
};

const deleteScheduledAccounts = async () => {
  try {
    console.log('Checking for deactivated accounts scheduled for deletion...');
    const now = new Date();
    const usersToDelete = await User.find({
      isDeactivated: true,
      scheduledDeletionAt: { $lte: now }
    }).select('_id mobile email');

    if (!usersToDelete.length) {
      console.log('No accounts due for permanent deletion today.');
      return;
    }

    const userIds = usersToDelete.map((user) => user._id);
    await User.deleteMany({ _id: { $in: userIds } });
    console.log(`Deleted ${userIds.length} deactivated account(s).`);
  } catch (error) {
    console.error('Error deleting scheduled accounts:', error);
  }
};

cron.schedule('0 0 * * *', () => {
  console.log('Running scheduled daily likes reset');
  resetDailyLikes();
}, {
  timezone: "Asia/Kolkata"
});

cron.schedule('30 0 * * *', () => {
  console.log('Running scheduled account cleanup');
  deleteScheduledAccounts();
}, {
  timezone: "Asia/Kolkata"
});

export { resetDailyLikes };

export const manualResetDailyLikes = async (req, res) => {
  try {
    await resetDailyLikes();
    res.status(200).json({
      status: "true",
      message: "Daily likes reset completed successfully"
    });
  } catch (error) {
    console.error('Manual reset error:', error);
    res.status(500).json({
      status: "false",
      message: "Failed to reset daily likes",
      error: error.message
    });
  }
};

export const manualAccountCleanup = async (req, res) => {
  try {
    await deleteScheduledAccounts();
    res.status(200).json({
      status: "true",
      message: "Account cleanup completed successfully"
    });
  } catch (error) {
    console.error('Manual cleanup error:', error);
    res.status(500).json({
      status: "false",
      message: "Failed to clean up accounts",
      error: error.message
    });
  }
};