import UserModel from "../../models/user.js";
import Match from "../../models/match.js";
import Swipe from "../../models/swipe.js";

export const userManagement = async (req, res) => {
  try {
    const userManagaement = await UserModel.find().select("_id name age email address.city status createdAt");

    let data = [];
    for (let user of userManagaement) {
      const joinedDate = user.createdAt.toLocaleDateString();
      data.push({
        userId: user?._id,
        userName: user?.name,
        userMail: user?.email,
        userAge: user?.age,
        userCity: user?.address?.city,
        userstatus: user?.status,
        userJoinedOn: joinedDate,
      });
    }

    res.status(200).json({
      status: true,
      message: "Data Fetched Successfully",
      data: data
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching users",
      error: error.message
    });
  }
};

export const getUserDetails = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID is required"
      });
    }

    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    const totalMatches = await Match.countDocuments({
      users: userId,
      isActive: true
    });

    const totalSwipes = await Swipe.countDocuments({
      swiper: userId
    });

    const likesGiven = await Swipe.countDocuments({
      swiper: userId,
      direction: "like"
    });

    const likesReceived = await Swipe.countDocuments({
      swipedOn: userId,
      direction: "like"
    });

    const age = user.dob ? new Date().getFullYear() - new Date(user.dob).getFullYear() : null;

    const userDetails = {
      basicInfo: {
        userId: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        gender: user.gender,
        age: age,
        dob: user.dob,
        status: user.status,
        plan: user.plan,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      },
      location: {
        address: user.address,
        location: user.location
      },
      profile: {
        bio: user.bio,
        interests: user.interests,
        profileImage: user.profileImage,
        preferences: user.preferences
      },
      statistics: {
        totalMatches,
        totalSwipes,
        likesGiven,
        likesReceived,
        matchRate: totalSwipes > 0 ? ((likesGiven / totalSwipes) * 100).toFixed(1) : 0
      },
      plans: {
        currentPlan: user.plan,
        buyingHistory: user.buyingHistory
      }
    };

    res.status(200).json({
      status: true,
      message: "User details retrieved successfully",
      data: userDetails
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching user details",
      error: error.message
    });
  }
};

export const getUserMatches = async (req, res) => {
  try {
    const { userId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID is required"
      });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const matches = await Match.find({
      users: userId,
      isActive: true
    })
    .populate("users", "name email profileImages gender age address.city status")
    .sort({ matchedAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));

    const total = await Match.countDocuments({
      users: userId,
      isActive: true
    });

    const formattedMatches = matches.map(match => {
      const otherUser = match.users.find(u => u._id.toString() !== userId);
      return {
        matchId: match._id,
        matchedUser: {
          userId: otherUser._id,
          name: otherUser.name,
          email: otherUser.email,
          gender: otherUser.gender,
          age: otherUser.age,
          city: otherUser.address?.city,
          status: otherUser.status,
          profileImages: otherUser.profileImages
        },
        matchedAt: match.matchedAt,
        initiatedBy: match.initiatedBy
      };
    });

    res.status(200).json({
      status: true,
      message: "User matches retrieved successfully",
      data: {
        matches: formattedMatches,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalMatches: total,
          hasNext: parseInt(page) * parseInt(limit) < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching user matches",
      error: error.message
    });
  }
};

export const approveRejectProfile = async (req, res) => {
  try {
    const { userId, action, reason } = req.body;

    if (!userId || !action) {
      return res.status(400).json({
        status: false,
        message: "User ID and action are required"
      });
    }

    if (!["approve", "reject", "suspend", "activate"].includes(action)) {
      return res.status(400).json({
        status: false,
        message: "Invalid action. Must be: approve, reject, suspend, or activate"
      });
    }

    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    let newStatus;
    let message;

    switch (action) {
      case "approve":
        newStatus = "Active";
        message = "Profile approved successfully";
        break;
      case "reject":
        newStatus = "Rejected";
        message = "Profile rejected successfully";
        break;
      case "suspend":
        newStatus = "Suspended";
        message = "Profile suspended successfully";
        break;
      case "activate":
        newStatus = "Active";
        message = "Profile activated successfully";
        break;
    }

    user.status = newStatus;

    if (!user.adminActions) {
      user.adminActions = [];
    }

    user.adminActions.push({
      action,
      reason: reason || "",
      performedBy: req.user._id,
      performedAt: new Date()
    });

    await user.save();

    res.status(200).json({
      status: true,
      message,
      data: {
        userId: user._id,
        name: user.name,
        email: user.email,
        newStatus,
        actionPerformed: action,
        reason: reason || "",
        performedAt: new Date()
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error updating profile status",
      error: error.message
    });
  }
};

export const bulkProfileAction = async (req, res) => {
  try {
    const { userIds, action, reason } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        status: false,
        message: "User IDs array is required"
      });
    }

    if (!["approve", "reject", "suspend", "activate"].includes(action)) {
      return res.status(400).json({
        status: false,
        message: "Invalid action. Must be: approve, reject, suspend, or activate"
      });
    }

    let newStatus;
    switch (action) {
      case "approve":
        newStatus = "Active";
        break;
      case "reject":
        newStatus = "Rejected";
        break;
      case "suspend":
        newStatus = "Suspended";
        break;
      case "activate":
        newStatus = "Active";
        break;
    }

    const updatePromises = userIds.map(userId => {
      return UserModel.findByIdAndUpdate(
        userId,
        {
          $set: { status: newStatus },
          $push: {
            adminActions: {
              action,
              reason: reason || "",
              performedBy: req.user._id,
              performedAt: new Date()
            }
          }
        },
        { new: true }
      );
    });

    const updatedUsers = await Promise.all(updatePromises);

    const successfulUpdates = updatedUsers.filter(user => user !== null);

    res.status(200).json({
      status: true,
      message: `${successfulUpdates.length} profiles ${action}d successfully`,
      data: {
        action,
        totalRequested: userIds.length,
        successfulUpdates: successfulUpdates.length,
        failedUpdates: userIds.length - successfulUpdates.length,
        newStatus,
        performedAt: new Date()
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error performing bulk action",
      error: error.message
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID is required"
      });
    }

    const user = await UserModel.findOneAndDelete({ _id: userId });

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User does not exist"
      });
    }

    return res.status(200).json({
      status: true,
      message: "User deleted successfully"
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error deleting user",
      error: error.message
    });
  }
};

export const UpdateStatus = async (req, res) => {
  try {
    const { userId, status } = req.body;

    if (!userId || !status) {
      return res.status(400).json({
        status: false,
        message: "User ID and status are required"
      });
    }

    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    user.status = status;
    await user.save();

    res.status(200).json({
      status: true,
      message: "User status updated successfully",
      data: {
        userId: user._id,
        status: user.status
      }
    });
  } catch (error) {
    console.error("Error updating user status:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error"
    });
  }
};

export const banUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const { banType, banDuration, reason } = req.body;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID is required"
      });
    }

    if (!banType || !['temporary', 'permanent'].includes(banType)) {
      return res.status(400).json({
        status: false,
        message: "Ban type must be 'temporary' or 'permanent'"
      });
    }

    if (banType === 'temporary') {
      if (!banDuration || banDuration < 7) {
        return res.status(400).json({
          status: false,
          message: "Temporary ban requires duration of at least 7 days"
        });
      }
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    if (user.banType === 'permanent') {
      return res.status(400).json({
        status: false,
        message: "User is already permanently banned"
      });
    }

    const updateData = {
      banType,
      banReason: reason || 'Violation of community guidelines',
      bannedAt: new Date(),
      bannedBy: req.user.id,
      status: banType === 'permanent' ? 'Banned' : 'Suspended'
    };

    if (banType === 'temporary') {
      updateData.banExpiresAt = new Date(Date.now() + banDuration * 24 * 60 * 60 * 1000);
    }

    await UserModel.findByIdAndUpdate(userId, updateData);

    res.status(200).json({
      status: true,
      message: `User ${banType === 'permanent' ? 'permanently banned' : `temporarily banned for ${banDuration} days`}`,
      data: {
        userId,
        banType,
        banReason: updateData.banReason,
        bannedAt: updateData.bannedAt,
        banExpiresAt: updateData.banExpiresAt || null,
        status: updateData.status
      }
    });

  } catch (error) {
    console.error("Error banning user:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

export const unbanUser = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        status: false,
        message: "User ID is required"
      });
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    if (user.banType === 'none') {
      return res.status(400).json({
        status: false,
        message: "User is not banned"
      });
    }

    await UserModel.findByIdAndUpdate(userId, {
      banType: 'none',
      banReason: null,
      banExpiresAt: null,
      bannedAt: null,
      bannedBy: null,
      status: 'Active'
    });

    res.status(200).json({
      status: true,
      message: "User unbanned successfully",
      data: {
        userId,
        previousBanType: user.banType,
        unbannedAt: new Date()
      }
    });

  } catch (error) {
    console.error("Error unbanning user:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

export const getBannedUsers = async (req, res) => {
  try {
    const { banType, page = 1, limit = 20 } = req.query;

    const filter = {};
    if (banType && banType !== 'all') {
      filter.banType = banType;
    } else {
      filter.banType = { $in: ['temporary', 'permanent'] };
    }

    const bannedUsers = await UserModel.find(filter)
      .populate('bannedBy', 'name email')
      .select('name email mobile banType banReason bannedAt banExpiresAt status')
      .sort({ bannedAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await UserModel.countDocuments(filter);

    const now = new Date();
    const expiredBans = bannedUsers.filter(user =>
      user.banType === 'temporary' && user.banExpiresAt && user.banExpiresAt <= now
    );

    if (expiredBans.length > 0) {
      const expiredIds = expiredBans.map(user => user._id);
      await UserModel.updateMany(
        { _id: { $in: expiredIds } },
        {
          banType: 'none',
          banReason: null,
          banExpiresAt: null,
          bannedAt: null,
          bannedBy: null,
          status: 'Active'
        }
      );
    }

    res.status(200).json({
      status: true,
      message: "Banned users retrieved successfully",
      data: {
        bannedUsers: bannedUsers.map(user => ({
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          banType: user.banType,
          banReason: user.banReason,
          bannedAt: user.bannedAt,
          banExpiresAt: user.banExpiresAt,
          bannedBy: user.bannedBy,
          status: user.status,
          isExpired: user.banType === 'temporary' && user.banExpiresAt && user.banExpiresAt <= now
        })),
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalBannedUsers: total,
          hasNext: page * limit < total,
          hasPrev: page > 1
        }
      }
    });

  } catch (error) {
    console.error("Error getting banned users:", error);
    res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message
    });
  }
};


