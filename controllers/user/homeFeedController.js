import User from "../../models/user.js";
import Swipe from "../../models/swipe.js";
import Block from "../../models/block.js";
import Match from "../../models/match.js";

export const getHomeFeed = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    let { page = 1, limit = 20 } = req.query;

    // sanitize and normalize paging params
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));

    const currentUser = await User.findById(userId).lean();
    if (!currentUser) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    if (!Array.isArray(currentUser.interestedIn) || currentUser.interestedIn.length === 0) {
      return res.status(400).json({
        status: false,
        message: "Please set your gender preference in profile settings",
      });
    }

    const interestedIn = currentUser.interestedIn.map(g => (g || '').toLowerCase());

    const alreadySwipedUsers = await Swipe.find({ swiper: userId }).select('swipedOn').lean();
    const swipedUserIds = (alreadySwipedUsers || []).map(s => s.swipedOn.toString());

    const matchedUsers = await Match.find({ users: { $in: [userId] }, isActive: true }).select('users').lean();
    const matchedUserIds = (matchedUsers || []).flatMap(m => 
      m.users.map(u => u.toString()).filter(id => id !== userId.toString())
    );

    const blockedUsers = await Block.find({ $or: [ { blocker: userId }, { blocked: userId } ] }).lean();
    const blockedUserIds = (blockedUsers || []).map(b => 
      b.blocker.toString() === userId.toString() ? b.blocked.toString() : b.blocker.toString()
    );

    // dedupe and normalize exclude ids
    const excludeSet = new Set([userId.toString(), ...swipedUserIds, ...matchedUserIds, ...blockedUserIds]);
    const excludeUserIds = Array.from(excludeSet);

    const genderFilter = interestedIn.map(gender => ({ gender: new RegExp(`^${gender}$`, 'i') }));

    // fetch users but exclude sensitive fields like password
    const users = await User.find({
      _id: { $nin: excludeUserIds },
      status: "Active",
      $or: genderFilter
    })
      .select('-password')
      .limit(limitNum)
      .skip((pageNum - 1) * limitNum)
      .sort({ createdAt: -1 })
      .lean();

    const totalUsers = await User.countDocuments({
      _id: { $nin: excludeUserIds },
      status: "Active",
      $or: genderFilter
    });

    const usersWithAge = users.map(user => {
      const age = user.dob ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) : null;
      
      const userCity = user.address?.city || null;
      const currentUserCity = currentUser.address?.city || null;
      const distance = (userCity && currentUserCity)
        ? (userCity === currentUserCity ? 'Nearby' : userCity)
        : (userCity || 'Unknown');
      
      return {
        ...user,
        age,
        distance,
      };
    });

    // Sort boosted users first for visibility (users with boostUntil in the future)
    const now = new Date();
    usersWithAge.sort((a, b) => {
      const aBoost = a.boostUntil && new Date(a.boostUntil) > now ? 1 : 0;
      const bBoost = b.boostUntil && new Date(b.boostUntil) > now ? 1 : 0;
      if (aBoost !== bBoost) return bBoost - aBoost; // boosted users first
      return 0; // preserve original ordering otherwise
    });

    return res.status(200).json({
      status: true,
      message: "Home feed fetched successfully",
      data: usersWithAge,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(totalUsers / limitNum),
        totalUsers,
        usersPerPage: limitNum,
        hasMore: pageNum * limitNum < totalUsers
      }
    });

  } catch (error) {
    console.error("Error fetching home feed:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch home feed",
      error: error.message,
    });
  }
};