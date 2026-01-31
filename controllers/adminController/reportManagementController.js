import ReportedUser from "../../models/reportedUser.js";
import User from "../../models/user.js";
import Block from "../../models/block.js";

export const getAllReports = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;

    const filter = {};
    if (status && status !== 'all') {
      filter.status = status;
    }

    const reports = await ReportedUser.find(filter)
      .populate('reporterUserId', 'name email profileImages')
      .populate('reportedUserId', 'name email profileImages status')
      .sort({ report_date: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await ReportedUser.countDocuments(filter);

    res.status(200).json({
      status: true,
      message: "Reports retrieved successfully",
      data: {
        reports,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalReports: total,
          hasNext: page * limit < total,
          hasPrev: page > 1
        }
      }
    });

  } catch (error) {
    console.error("Error getting reports:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

export const getReportDetails = async (req, res) => {
  try {
    const { reportId } = req.params;

    const report = await ReportedUser.findById(reportId)
      .populate('reporterUserId', 'name email profileImages mobile')
      .populate('reportedUserId', 'name email profileImages mobile status');

    if (!report) {
      return res.status(404).json({
        status: false,
        message: "Report not found"
      });
    }

    res.status(200).json({
      status: true,
      message: "Report details retrieved successfully",
      data: report
    });

  } catch (error) {
    console.error("Error getting report details:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};


export const updateReportStatus = async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status, action, adminNotes } = req.body;

    const validStatuses = ['pending', 'resolved', 'ignored'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        status: false,
        message: "Invalid status. Must be: pending, resolved, or ignored"
      });
    }

    const validActions = ['none', 'warned', 'temporary_ban', 'permanent_ban'];
    if (action && !validActions.includes(action)) {
      return res.status(400).json({
        status: false,
        message: "Invalid action. Must be: none, warned, temporary_ban, or permanent_ban"
      });
    }

    const report = await ReportedUser.findById(reportId);
    if (!report) {
      return res.status(404).json({
        status: false,
        message: "Report not found"
      });
    }

    report.status = status;
    if (action) {
      report.action_taken = action;
      report.action_date = new Date();
    }
    if (adminNotes) {
      report.admin_notes = adminNotes;
    }

    await report.save();

    if (action === 'temporary_ban' || action === 'permanent_ban') {
      const banType = action === 'permanent_ban' ? 'permanent' : 'temporary';
      const banReason = adminNotes || 'Violation of community guidelines';

      const updateData = {
        banType,
        banReason,
        bannedAt: new Date(),
        bannedBy: req.user.id,
        status: banType === 'permanent' ? 'Banned' : 'Suspended'
      };

      await User.findByIdAndUpdate(report.reportedUserId, updateData);
    }

    res.status(200).json({
      status: true,
      message: "Report updated successfully",
      data: {
        reportId: report._id,
        status: report.status,
        action_taken: report.action_taken,
        updatedAt: report.updatedAt
      }
    });

  } catch (error) {
    console.error("Error updating report:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

export const getReportsStats = async (req, res) => {
  try {
    const stats = await ReportedUser.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    const totalReports = await ReportedUser.countDocuments();
    const pendingReports = await ReportedUser.countDocuments({ status: 'pending' });
    const resolvedReports = await ReportedUser.countDocuments({ status: 'resolved' });

    const mostReported = await ReportedUser.aggregate([
      { $match: { status: 'pending' } },
      {
        $group: {
          _id: '$reportedUserId',
          reportCount: { $sum: 1 }
        }
      },
      { $sort: { reportCount: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          userId: '$_id',
          name: '$user.name',
          email: '$user.email',
          reportCount: 1
        }
      }
    ]);

    res.status(200).json({
      status: true,
      message: "Reports statistics retrieved successfully",
      data: {
        total: totalReports,
        pending: pendingReports,
        resolved: resolvedReports,
        byStatus: stats,
        mostReportedUsers: mostReported
      }
    });

  } catch (error) {
    console.error("Error getting reports stats:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};


export const bulkUpdateReports = async (req, res) => {
  try {
    const { reportIds, status, action, adminNotes } = req.body;

    if (!reportIds || !Array.isArray(reportIds) || reportIds.length === 0) {
      return res.status(400).json({
        status: false,
        message: "Report IDs array is required"
      });
    }

    const validStatuses = ['pending', 'resolved', 'ignored'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        status: false,
        message: "Invalid status"
      });
    }

    const validActions = ['none', 'warned', 'temporary_ban', 'permanent_ban'];
    if (action && !validActions.includes(action)) {
      return res.status(400).json({
        status: false,
        message: "Invalid action"
      });
    }

    const updateData = { updatedAt: new Date() };
    if (status) updateData.status = status;
    if (action) {
      updateData.action_taken = action;
      updateData.action_date = new Date();
    }
    if (adminNotes) updateData.admin_notes = adminNotes;

    const result = await ReportedUser.updateMany(
      { _id: { $in: reportIds } },
      updateData
    );

    if (action === 'temporary_ban' || action === 'permanent_ban') {
      const reports = await ReportedUser.find({ _id: { $in: reportIds } });
      const userIds = reports.map(report => report.reportedUserId);

      const banType = action === 'permanent_ban' ? 'permanent' : 'temporary';
      const banReason = adminNotes || 'Violation of community guidelines';

      const userUpdateData = {
        banType,
        banReason,
        bannedAt: new Date(),
        bannedBy: req.user.id,
        status: banType === 'permanent' ? 'Banned' : 'Suspended'
      };

      if (banType === 'temporary') {
        const banDuration = req.body.banDuration || 7;
        const minDuration = 7;
        const actualDuration = Math.max(banDuration, minDuration);
        userUpdateData.banExpiresAt = new Date(Date.now() + actualDuration * 24 * 60 * 60 * 1000);
      }

      await User.updateMany(
        { _id: { $in: userIds } },
        userUpdateData
      );
    }

    res.status(200).json({
      status: true,
      message: `${result.modifiedCount} reports updated successfully`,
      data: {
        modifiedCount: result.modifiedCount,
        matchedCount: result.matchedCount
      }
    });

  } catch (error) {
    console.error("Error bulk updating reports:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};