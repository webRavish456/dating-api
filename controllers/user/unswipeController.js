import Swipe from "../../models/swipe.js";
import User from "../../models/user.js";
import Match from "../../models/match.js";
import Like from "../../models/like.js";
import { getEffectivePlanFeatures } from "../../utility/planService.js";


export const unswipeUser = async (req, res) => {
  try {
    const swiperId = req.user.userId || req.user.id;
    const { swipedOnId } = req.body;

    if (!swipedOnId) {
      return res.status(400).json({
        status: false,
        message: "Swiped user ID is required"
      });
    }

    const deletedSwipe = await Swipe.findOneAndDelete({
      swiper: swiperId,
      swipedOn: swipedOnId
    });

    if (!deletedSwipe) {
      return res.status(404).json({
        status: false,
        message: "Swipe not found"
      });
    }

    return res.status(200).json({
      status: true,
      message: "User unswiped successfully",
      unswipedUser: swipedOnId
    });

  } catch (error) {
    console.error("Unswipe user error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to unswipe user",
      error: error.message
    });
  }
};


export const clearAllSwipes = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;

    const result = await Swipe.deleteMany({ swiper: userId });

    return res.status(200).json({
      status: true,
      message: "All swipes cleared successfully",
      deletedCount: result.deletedCount
    });

  } catch (error) {
    console.error("Clear swipes error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to clear swipes",
      error: error.message
    });
  }
};


export const getSwipedUsers = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;

    const swipes = await Swipe.find({ swiper: userId })
      .populate('swipedOn')
      .sort({ createdAt: -1 });

    const swipedUsers = swipes.map(swipe => ({
      swipeId: swipe._id,
      user: swipe.swipedOn,
      direction: swipe.direction,
      swipedAt: swipe.createdAt
    }));

    return res.status(200).json({
      status: true,
      message: "Swiped users fetched successfully",
      count: swipedUsers.length,
      swipes: swipedUsers
    });

  } catch (error) {
    console.error("Get swiped users error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch swiped users",
      error: error.message
    });
  }
};


export const undoLastSwipe = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;

    const planFeatures = await getEffectivePlanFeatures(userId);
    if (!planFeatures.rewindAllowed) {
      return res.status(403).json({
        status: false,
        message: "Rewind is not available on your plan. Upgrade to Gold to undo your last action.",
        feature: "rewindAllowed",
      });
    }

    const user = await User.findById(userId).select("lastSwipeAction").lean();
    const lastAction = user?.lastSwipeAction;

    if (lastAction?.referenceType && lastAction?.referenceId) {
      const sortedUsers = [userId, lastAction.targetUserId].sort((a, b) => a.toString().localeCompare(b.toString()));
      const existingMatch = await Match.findOne({
        users: sortedUsers,
        isActive: true,
      });

      if (existingMatch) {
        return res.status(409).json({
          status: false,
          message: "Cannot rewind because a match already exists with this user. Please unmatch first.",
          matchId: existingMatch._id,
        });
      }

      if (lastAction.referenceType === "swipe") {
        const deletedSwipe = await Swipe.findByIdAndDelete(lastAction.referenceId);
        if (deletedSwipe && lastAction.actionType === "like") {
          await User.findByIdAndUpdate(userId, {
            $inc: { remainingLikes: 1 },
            lastSwipeAction: null,
          });
        } else if (deletedSwipe) {
          await User.findByIdAndUpdate(userId, { lastSwipeAction: null });
        }
        return res.status(200).json({
          status: true,
          message: `Undid last ${lastAction.actionType === "like" ? "like" : "pass"}`,
          restoredUser: lastAction.targetUserId,
          direction: lastAction.actionType,
          restoredLike: lastAction.actionType === "like",
        });
      }

      if (lastAction.referenceType === "like") {
        const likeDoc = await Like.findById(lastAction.referenceId);
        if (!likeDoc) {
          await User.findByIdAndUpdate(userId, { lastSwipeAction: null });
          return res.status(404).json({
            status: false,
            message: "The like to undo was not found.",
          });
        }
        const likedToId = likeDoc.likedTo;
        const isSuper = lastAction.actionType === "superlike";

        await Like.updateOne(
          { _id: lastAction.referenceId },
          {
            $pull: { likedBy: userId },
            $inc: isSuper
              ? { superLike: -1 }
              : { like: -1 },
          }
        );

        const updatePayload = { lastSwipeAction: null };
        if (isSuper) {
          updatePayload.$inc = { remainingSuperLikes: 1 };
        } else {
          updatePayload.$inc = { remainingLikes: 1 };
        }
        await User.findByIdAndUpdate(userId, updatePayload);

        return res.status(200).json({
          status: true,
          message: `Undid last ${isSuper ? "super like" : "like"}`,
          restoredUser: likedToId,
          direction: lastAction.actionType,
          restoredSuperLike: isSuper,
        });
      }
    }

    const lastSwipe = await Swipe.findOne({ swiper: userId }).sort({ createdAt: -1 });
    if (!lastSwipe) {
      return res.status(404).json({
        status: false,
        message: "No swipe found to undo",
      });
    }

    const sortedUsers = [userId, lastSwipe.swipedOn].sort((a, b) => a.toString().localeCompare(b.toString()));
    const existingMatch = await Match.findOne({
      users: sortedUsers,
      isActive: true,
    });

    if (existingMatch) {
      return res.status(409).json({
        status: false,
        message: "Cannot undo swipe because a match already exists. Please unmatch first.",
        matchId: existingMatch._id,
      });
    }

    await Swipe.deleteOne({ _id: lastSwipe._id });

    return res.status(200).json({
      status: true,
      message: `Undid last ${lastSwipe.direction === "pass" ? "pass" : "like"}`,
      restoredUser: lastSwipe.swipedOn,
      direction: lastSwipe.direction,
    });
  } catch (error) {
    console.error("Undo swipe error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to undo swipe",
      error: error.message,
    });
  }
};
