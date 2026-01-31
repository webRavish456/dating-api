import User from "../../models/user.js";
import Block from "../../models/block.js";
import ReportedUser from "../../models/reportedUser.js";

/**
 * Block a user
 * Prevents the blocked user from seeing the blocker's profile, messaging, or matching
 */
export const blockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const blockerId = req.user.id;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID to block is required"
      });
    }

    if (blockerId === userId) {
      return res.status(400).json({
        status: false,
        message: "You cannot block yourself"
      });
    }

    const userToBlock = await User.findById(userId);
    if (!userToBlock) {
      return res.status(404).json({
        status: false,
        message: "User to block not found"
      });
    }

    const existingBlock = await Block.findOne({
      blocker: blockerId,
      blocked: userId
    });

    if (existingBlock) {
      return res.status(400).json({
        status: false,
        message: "You have already blocked this user"
      });
    }

    const { reason } = req.body;

    const block = await Block.create({
      blocker: blockerId,
      blocked: userId,
      reason: reason || "other"
    });

    const Match = (await import("../../models/match.js")).default;
    await Match.findOneAndDelete({
      users: { $all: [blockerId, userId] }
    });

    res.status(200).json({
      status: true,
      message: "User blocked successfully",
      data: {
        blockedUser: {
          id: userToBlock._id,
          name: userToBlock.name
        },
        blockedAt: block.blockedAt,
        reason: block.reason
      }
    });

  } catch (error) {
    console.error("Error blocking user:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

/**
 * Unblock a user
 * Allows the previously blocked user to interact again
 */
export const unblockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const blockerId = req.user.id;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID to unblock is required"
      });
    }

    const block = await Block.findOneAndDelete({
      blocker: blockerId,
      blocked: userId
    });

    if (!block) {
      return res.status(404).json({
        status: false,
        message: "You have not blocked this user"
      });
    }

    res.status(200).json({
      status: true,
      message: "User unblocked successfully",
      data: {
        unblockedUserId: userId,
        unblockedAt: new Date()
      }
    });

  } catch (error) {
    console.error("Error unblocking user:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

/**
 * Get list of blocked users for the current user
 */
export const getBlockedUsers = async (req, res) => {
  try {
    const userId = req.user.id;

    const blockedUsers = await Block.find({ blocker: userId })
      .populate('blocked', 'name email profileImages gender')
      .sort({ blockedAt: -1 });

    res.status(200).json({
      status: true,
      message: "Blocked users retrieved successfully",
      data: {
        count: blockedUsers.length,
        blockedUsers: blockedUsers.map(block => ({
          id: block.blocked._id,
          name: block.blocked.name,
          email: block.blocked.email,
          profileImages: block.blocked.profileImages,
          gender: block.blocked.gender,
          blockedAt: block.blockedAt,
          reason: block.reason
        }))
      }
    });

  } catch (error) {
    console.error("Error getting blocked users:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

/**
 * Check if a user is blocked by the current user
 */
export const checkBlockStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user.id;

    const block = await Block.findOne({
      blocker: currentUserId,
      blocked: userId
    });

    res.status(200).json({
      status: true,
      data: {
        isBlocked: !!block,
        blockedAt: block?.blockedAt || null,
        reason: block?.reason || null
      }
    });

  } catch (error) {
    console.error("Error checking block status:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

/**
 * Report a user for inappropriate behavior
 */
export const reportUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const reporterId = req.user.id;
    const { reason, description } = req.body;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID to report is required"
      });
    }

    if (!reason) {
      return res.status(400).json({
        status: false,
        message: "Report reason is required"
      });
    }

    const validReasons = ["harassment", "spam", "inappropriate_content", "fake_profile", "offensive_behavior", "other"];
    if (!validReasons.includes(reason)) {
      return res.status(400).json({
        status: false,
        message: "Invalid report reason",
        validReasons
      });
    }

    if (reporterId === userId) {
      return res.status(400).json({
        status: false,
        message: "You cannot report yourself"
      });
    }

    const userToReport = await User.findById(userId);
    if (!userToReport) {
      return res.status(404).json({
        status: false,
        message: "User to report not found"
      });
    }

    const recentReport = await ReportedUser.findOne({
      reporterUserId: reporterId,
      reportedUserId: userId,
      report_date: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    if (recentReport) {
      return res.status(400).json({
        status: false,
        message: "You have already reported this user in the last 24 hours"
      });
    }

    // Create report
    const report = await ReportedUser.create({
      reporterUserId: reporterId,
      reportedUserId: userId,
      reason,
      description: description || ""
    });

    // Update report count for the reported user
    const reportCount = await ReportedUser.countDocuments({
      reportedUserId: userId,
      status: "pending"
    });

    await ReportedUser.updateMany(
      { reportedUserId: userId },
      { number_of_reports: reportCount }
    );

    res.status(200).json({
      status: true,
      message: "User reported successfully. Our team will review this report.",
      data: {
        reportId: report._id,
        reportedUser: {
          id: userToReport._id,
          name: userToReport.name
        },
        reason,
        reportedAt: report.report_date
      }
    });

  } catch (error) {
    console.error("Error reporting user:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

/**
 * Get user's own reports
 */
export const getMyReports = async (req, res) => {
  try {
    const userId = req.user.id;

    const reports = await ReportedUser.find({ reporterUserId: userId })
      .populate('reportedUserId', 'name email profileImages')
      .sort({ report_date: -1 });

    res.status(200).json({
      status: true,
      message: "Reports retrieved successfully",
      data: {
        count: reports.length,
        reports: reports.map(report => ({
          id: report._id,
          reportedUser: {
            id: report.reportedUserId._id,
            name: report.reportedUserId.name,
            email: report.reportedUserId.email,
            profileImages: report.reportedUserId.profileImages
          },
          reason: report.reason,
          description: report.description,
          status: report.status,
          reportedAt: report.report_date
        }))
      }
    });

  } catch (error) {
    console.error("Error getting user reports:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};