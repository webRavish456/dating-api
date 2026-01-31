import User from "../models/user.js";

/**
 * Middleware to check if user account is active (not banned or suspended)
 * Should be used after verifyToken middleware
 */
const checkUserStatus = async (req, res, next) => {
  try {
    // JWT token can have userId or id field
    const userId = req.user.userId || req.user.id;

    if (!userId) {
      return res.status(401).json({
        status: false,
        message: "User ID not found in token"
      });
    }

    // Get user details
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    // Check if user is banned or suspended
    if (user.banType === 'permanent') {
      return res.status(403).json({
        status: false,
        message: "Your account has been permanently banned. Please contact support for more information.",
        accountStatus: "permanently_banned",
        banReason: user.banReason,
        bannedAt: user.bannedAt
      });
    }

    if (user.banType === 'temporary') {
      const now = new Date();
      if (user.banExpiresAt && user.banExpiresAt > now) {
        // Ban is still active
        const remainingTime = Math.ceil((user.banExpiresAt - now) / (1000 * 60 * 60 * 24)); // days remaining
        return res.status(403).json({
          status: false,
          message: `Your account is temporarily banned for ${remainingTime} more days. Please contact support for more information.`,
          accountStatus: "temporarily_banned",
          banReason: user.banReason,
          bannedAt: user.bannedAt,
          banExpiresAt: user.banExpiresAt,
          daysRemaining: remainingTime
        });
      } else {
        // Ban has expired, reactivate the user
        await User.findByIdAndUpdate(userId, {
          banType: "none",
          banReason: null,
          banExpiresAt: null,
          bannedAt: null,
          bannedBy: null,
          status: "Active"
        });
        // Continue with the request since ban expired
      }
    }

    // Check if user is deactivated
    if (user.isDeactivated) {
      return res.status(403).json({
        status: false,
        message: "Your account has been deactivated and is scheduled for deletion.",
        accountStatus: "deactivated",
        scheduledDeletionAt: user.scheduledDeletionAt,
      });
    }

    // Check if user is active
    if (user.status !== 'Active') {
      return res.status(403).json({
        status: false,
        message: "Your account is not active. Please contact support.",
        accountStatus: user.status
      });
    }

    // Add user details to request for use in controllers
    req.userDetails = user;
    next();

  } catch (error) {
    console.error("Error checking user status:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

export default checkUserStatus;