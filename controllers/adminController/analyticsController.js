import UserModel from "../../models/user.js";
import MatchModel from "../../models/match.js";
import LikeModel from "../../models/like.js";
import Swipe from "../../models/swipe.js";
import Message from "../../models/message.js";

export const getSystemAnalytics = async (req, res) => {
  try {
    const totalUsers = await UserModel.countDocuments();
    const activeUsers = await UserModel.countDocuments({ status: "Active" });
    const inactiveUsers = await UserModel.countDocuments({ status: { $ne: "Active" } });

    const maleUsers = await UserModel.countDocuments({ gender: "male" });
    const femaleUsers = await UserModel.countDocuments({ gender: "female" });
    const otherGender = totalUsers - maleUsers - femaleUsers;

    const freeUsers = await UserModel.countDocuments({ plan: "free" });
    const paidUsers = await UserModel.countDocuments({ plan: { $ne: "free" } });

    const totalMatches = await MatchModel.countDocuments();
    const totalLikes = await LikeModel.countDocuments();
    const totalSwipes = await Swipe.countDocuments();
    const totalMessages = await Message.countDocuments();

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const newUsersLastWeek = await UserModel.countDocuments({
      createdAt: { $gte: sevenDaysAgo }
    });

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dailySignups = await UserModel.aggregate([
      { $match: { createdAt: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    const currentYear = new Date().getFullYear();
    const age18_25 = await UserModel.countDocuments({
      dob: {
        $gte: new Date(currentYear - 25, 0, 1),
        $lte: new Date(currentYear - 18, 11, 31)
      }
    });
    const age26_35 = await UserModel.countDocuments({
      dob: {
        $gte: new Date(currentYear - 35, 0, 1),
        $lte: new Date(currentYear - 26, 11, 31)
      }
    });
    const age36Plus = await UserModel.countDocuments({
      dob: { $lt: new Date(currentYear - 35, 0, 1) }
    });

    const topCities = await UserModel.aggregate([
      { $match: { "address.city": { $exists: true, $ne: null } } },
      {
        $group: {
          _id: "$address.city",
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    const topCountries = await UserModel.aggregate([
      { $match: { "address.country": { $exists: true, $ne: null } } },
      {
        $group: {
          _id: "$address.country",
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    const likeStats = await LikeModel.aggregate([
      {
        $group: {
          _id: null,
          totalLikes: { $sum: "$like" },
          totalSuperLikes: { $sum: "$superLike" }
        }
      }
    ]);

    const swipeStats = await Swipe.aggregate([
      {
        $group: {
          _id: "$direction",
          count: { $sum: 1 }
        }
      }
    ]);

    const messageStats = await Message.aggregate([
      {
        $group: {
          _id: "$messageType",
          count: { $sum: 1 }
        }
      }
    ]);

    res.status(200).json({
      status: true,
      message: "System analytics retrieved successfully",
      data: {
        overview: {
          totalUsers,
          activeUsers,
          inactiveUsers,
          newUsersLastWeek,
          totalMatches,
          totalLikes: likeStats[0]?.totalLikes || 0,
          totalSuperLikes: likeStats[0]?.totalSuperLikes || 0,
          totalSwipes,
          totalMessages
        },
        demographics: {
          gender: {
            male: maleUsers,
            female: femaleUsers,
            other: otherGender,
            malePercentage: totalUsers > 0 ? ((maleUsers / totalUsers) * 100).toFixed(1) : 0,
            femalePercentage: totalUsers > 0 ? ((femaleUsers / totalUsers) * 100).toFixed(1) : 0
          },
          ageDistribution: {
            age18_25,
            age26_35,
            age36Plus
          }
        },
        geography: {
          topCities,
          topCountries
        },
        plans: {
          free: freeUsers,
          paid: paidUsers,
          paidPercentage: totalUsers > 0 ? ((paidUsers / totalUsers) * 100).toFixed(1) : 0
        },
        engagement: {
          totalMatches,
          totalLikes,
          avgMatchesPerUser: totalUsers > 0 ? (totalMatches / totalUsers).toFixed(2) : 0,
          avgLikesPerUser: totalUsers > 0 ? (totalLikes / totalUsers).toFixed(2) : 0,
          swipeStats,
          messageStats
        },
        trends: {
          dailySignups
        },
        generatedAt: new Date().toISOString(),
        generatedBy: req.user.email
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching system analytics",
      error: error.message
    });
  }
};

export const getUserGrowth = async (req, res) => {
  try {
    const { days = 30 } = req.query;

    const daysAgo = new Date();
    daysAgo.setDate(daysAgo.getDate() - parseInt(days));

    const users = await UserModel.find({
      createdAt: { $gte: daysAgo }
    }).select("createdAt");

    const growthData = {};
    users.forEach(user => {
      const date = user.createdAt.toISOString().split('T')[0];
      growthData[date] = (growthData[date] || 0) + 1;
    });

    const formattedData = Object.entries(growthData).map(([date, count]) => ({
      date,
      newUsers: count
    })).sort((a, b) => new Date(a.date) - new Date(b.date));

    res.status(200).json({
      status: true,
      message: `User growth for last ${days} days`,
      data: formattedData
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching user growth",
      error: error.message
    });
  }
};

export const searchUsers = async (req, res) => {
  try {
    const {
      search,
      gender,
      status,
      plan,
      ageMin,
      ageMax,
      city,
      page = 1,
      limit = 20
    } = req.query;

    const filter = {};

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { mobile: { $regex: search, $options: 'i' } }
      ];
    }

    if (gender) filter.gender = gender;
    if (status) filter.status = status;
    if (plan) filter.plan = plan;
    if (city) filter['address.city'] = { $regex: city, $options: 'i' };

    if (ageMin || ageMax) {
      const currentYear = new Date().getFullYear();
      filter.dob = {};
      if (ageMax) {
        filter.dob.$gte = new Date(currentYear - parseInt(ageMax), 0, 1);
      }
      if (ageMin) {
        filter.dob.$lte = new Date(currentYear - parseInt(ageMin), 11, 31);
      }
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const users = await UserModel.find(filter)
      .select("name email mobile gender dob status plan address.city createdAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await UserModel.countDocuments(filter);

    const formattedUsers = users.map(user => {
      const age = new Date().getFullYear() - new Date(user.dob).getFullYear();
      return {
        userId: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        gender: user.gender,
        age,
        status: user.status,
        plan: user.plan,
        city: user.address?.city,
        joinedOn: user.createdAt.toLocaleDateString()
      };
    });

    res.status(200).json({
      status: true,
      message: "Users retrieved successfully",
      data: formattedUsers,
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
      message: "Error searching users",
      error: error.message
    });
  }
};

export const getUserActivity = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await UserModel.findById(userId)
      .select("name email mobile status plan createdAt updatedAt");

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found"
      });
    }

    const likes = await LikeModel.find({ fromUser: userId }).countDocuments();
    const receivedLikes = await LikeModel.find({ toUser: userId }).countDocuments();

    const matches = await MatchModel.find({
      $or: [{ user1: userId }, { user2: userId }]
    }).countDocuments();

    res.status(200).json({
      status: true,
      message: "User activity retrieved successfully",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          status: user.status,
          plan: user.plan,
          joinedOn: user.createdAt,
          lastUpdated: user.updatedAt
        },
        activity: {
          likesSent: likes,
          likesReceived: receivedLikes,
          totalMatches: matches
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching user activity",
      error: error.message
    });
  }
};

export const getGeographicAnalytics = async (req, res) => {
  try {
    const { type = 'city', limit = 20 } = req.query;

    let field, groupBy;
    if (type === 'country') {
      field = 'address.country';
      groupBy = '$address.country';
    } else if (type === 'state') {
      field = 'address.state';
      groupBy = '$address.state';
    } else {
      field = 'address.city';
      groupBy = '$address.city';
    }

    const geoData = await UserModel.aggregate([
      { $match: { [field]: { $exists: true, $ne: null, $ne: '' } } },
      {
        $group: {
          _id: groupBy,
          totalUsers: { $sum: 1 },
          activeUsers: {
            $sum: { $cond: [{ $eq: ["$status", "Active"] }, 1, 0] }
          },
          maleUsers: {
            $sum: { $cond: [{ $eq: ["$gender", "male"] }, 1, 0] }
          },
          femaleUsers: {
            $sum: { $cond: [{ $eq: ["$gender", "female"] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          location: "$_id",
          totalUsers: 1,
          activeUsers: 1,
          maleUsers: 1,
          femaleUsers: 1,
          activePercentage: {
            $multiply: [
              { $divide: ["$activeUsers", "$totalUsers"] },
              100
            ]
          }
        }
      },
      { $sort: { totalUsers: -1 } },
      { $limit: parseInt(limit) }
    ]);

    res.status(200).json({
      status: true,
      message: `${type} analytics retrieved successfully`,
      data: {
        type,
        locations: geoData,
        totalLocations: geoData.length
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching geographic analytics",
      error: error.message
    });
  }
};

export const getFeatureUsageAnalytics = async (req, res) => {
  try {
    const swipeStats = await Swipe.aggregate([
      {
        $group: {
          _id: "$direction",
          count: { $sum: 1 },
          uniqueUsers: { $addToSet: "$swiper" }
        }
      },
      {
        $project: {
          feature: "$_id",
          totalActions: "$count",
          uniqueUsers: { $size: "$uniqueUsers" }
        }
      }
    ]);

    const likeStats = await LikeModel.aggregate([
      {
        $group: {
          _id: null,
          totalRegularLikes: { $sum: "$like" },
          totalSuperLikes: { $sum: "$superLike" },
          uniqueUsers: { $addToSet: "$likedBy" }
        }
      },
      {
        $project: {
          _id: 0,
          regularLikes: "$totalRegularLikes",
          superLikes: "$totalSuperLikes",
          uniqueUsers: { $size: "$uniqueUsers" }
        }
      }
    ]);

    const messageStats = await Message.aggregate([
      {
        $group: {
          _id: "$messageType",
          count: { $sum: 1 },
          uniqueUsers: { $addToSet: "$sender" }
        }
      },
      {
        $project: {
          feature: "$_id",
          totalMessages: "$count",
          uniqueUsers: { $size: "$uniqueUsers" }
        }
      }
    ]);

    const matchStats = await MatchModel.aggregate([
      {
        $group: {
          _id: "$matchType",
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          feature: "$_id",
          totalMatches: "$count"
        }
      }
    ]);

    const planStats = await UserModel.aggregate([
      {
        $group: {
          _id: "$plan",
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          plan: "$_id",
          users: "$count"
        }
      },
      { $sort: { users: -1 } }
    ]);

    res.status(200).json({
      status: true,
      message: "Feature usage analytics retrieved successfully",
      data: {
        swipes: swipeStats,
        likes: likeStats[0] || { regularLikes: 0, superLikes: 0, uniqueUsers: 0 },
        messages: messageStats,
        matches: matchStats,
        plans: planStats,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching feature usage analytics",
      error: error.message
    });
  }
};

export const getTimeBasedTrends = async (req, res) => {
  try {
    const { period = 'daily', days = 30 } = req.query;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    let dateFormat, groupBy;
    if (period === 'weekly') {
      dateFormat = "%Y-W%U";
      groupBy = { $dateToString: { format: dateFormat, date: "$createdAt" } };
    } else if (period === 'monthly') {
      dateFormat = "%Y-%m";
      groupBy = { $dateToString: { format: dateFormat, date: "$createdAt" } };
    } else {
      dateFormat = "%Y-%m-%d";
      groupBy = { $dateToString: { format: dateFormat, date: "$createdAt" } };
    }

    const userTrends = await UserModel.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: groupBy,
          newUsers: { $sum: 1 },
          activeUsers: {
            $sum: { $cond: [{ $eq: ["$status", "Active"] }, 1, 0] }
          }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    const matchTrends = await MatchModel.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: groupBy,
          newMatches: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    const messageTrends = await Message.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: groupBy,
          newMessages: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    const swipeTrends = await Swipe.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: groupBy,
          totalSwipes: { $sum: 1 },
          likes: {
            $sum: { $cond: [{ $eq: ["$direction", "like"] }, 1, 0] }
          },
          passes: {
            $sum: { $cond: [{ $eq: ["$direction", "pass"] }, 1, 0] }
          }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    res.status(200).json({
      status: true,
      message: `${period} trends for last ${days} days`,
      data: {
        period,
        days,
        trends: {
          users: userTrends,
          matches: matchTrends,
          messages: messageTrends,
          swipes: swipeTrends
        },
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching time-based trends",
      error: error.message
    });
  }
};

export const getRevenueAnalytics = async (req, res) => {
  try {
    const planRevenue = await UserModel.aggregate([
      { $match: { plan: { $ne: "free" } } },
      {
        $group: {
          _id: "$plan",
          users: { $sum: 1 },
          estimatedRevenue: {
            $sum: {
              $switch: {
                branches: [
                  { case: { $eq: ["$plan", "premium"] }, then: 99 },
                  { case: { $eq: ["$plan", "gold"] }, then: 199 },
                  { case: { $eq: ["$plan", "platinum"] }, then: 299 }
                ],
                default: 0
              }
            }
          }
        }
      },
      { $sort: { users: -1 } }
    ]);

    const totalRevenue = planRevenue.reduce((sum, plan) => sum + plan.estimatedRevenue, 0);
    const totalPaidUsers = planRevenue.reduce((sum, plan) => sum + plan.users, 0);

    res.status(200).json({
      status: true,
      message: "Revenue analytics retrieved successfully",
      data: {
        planRevenue,
        summary: {
          totalRevenue,
          totalPaidUsers,
          averageRevenuePerUser: totalPaidUsers > 0 ? (totalRevenue / totalPaidUsers).toFixed(2) : 0
        },
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching revenue analytics",
      error: error.message
    });
  }
};
