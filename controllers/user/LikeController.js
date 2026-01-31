import Like from "../../models/like.js";
import User from "../../models/user.js";
import Match from "../../models/match.js";
import Block from "../../models/block.js";
import Conversation from "../../models/conversation.js";
import { getEffectivePlanFeatures } from "../../utility/planService.js";

export const likeCount = async (req, res) => {
  try {
    const { likedTo, likedBy, like = 0, superLike = 0 } = req.body;
    let matched = false;
    let matchId = null;

    if (!likedTo || !likedBy || (like === 0 && superLike === 0)) {
      return res.status(400).json({ status: "false", message: "Invalid like data" });
    }

    const existingMatch = await Match.findOne({
      users: { $all: [likedBy, likedTo] },
      isActive: true
    });

    if (existingMatch) {
      return res.status(400).json({
        status: "false",
        message: "Users are already matched. Cannot send likes to matched users.",
        matchId: existingMatch._id,
        matchType: existingMatch.matchType
      });
    }

    const blockExists = await Block.findOne({
      $or: [
        { blocker: likedBy, blocked: likedTo },
        { blocker: likedTo, blocked: likedBy }
      ]
    });

    if (blockExists) {
      return res.status(403).json({
        status: "false",
        message: "Cannot interact with this user due to a block."
      });
    }

    const userLiking = await User.findById(likedBy).select("remainingLikes remainingSuperLikes");
    if (!userLiking) {
      return res.status(404).json({ status: "false", message: "User not found" });
    }

    const planFeatures = await getEffectivePlanFeatures(likedBy);
    const effectiveLike = planFeatures.unlimitedSwipes ? 0 : (like || 0);

    if ((superLike || 0) > 0) {
      const rsl = userLiking.remainingSuperLikes;
      if (rsl !== -1 && (rsl == null || rsl < superLike)) {
        return res.status(403).json({
          status: "false",
          message: "No super likes left. Upgrade your plan or try again tomorrow.",
          remainingSuperLikes: rsl ?? 0,
        });
      }
    }
    if (effectiveLike > 0) {
      const rl = userLiking.remainingLikes;
      if (rl !== -1 && (rl == null || rl < effectiveLike)) {
        return res.status(403).json({
          status: "false",
          message: "No likes left today. Upgrade your plan or try again tomorrow.",
          remainingLikes: rl ?? 0,
        });
      }
    }

    // Atomically decrement remaining likes/superLikes; don't subtract likes when unlimitedSwipes
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: likedBy,
        $and: [
          { $or: [{ remainingLikes: { $gte: effectiveLike } }, { remainingLikes: -1 }] },
          { $or: [{ remainingSuperLikes: { $gte: superLike } }, { remainingSuperLikes: -1 }] }
        ]
      },
      [
        {
          $set: {
            remainingLikes: {
              $cond: [ { $eq: ["$remainingLikes", -1] }, -1, { $subtract: ["$remainingLikes", effectiveLike] } ]
            },
            remainingSuperLikes: {
              $cond: [ { $eq: ["$remainingSuperLikes", -1] }, -1, { $subtract: ["$remainingSuperLikes", superLike] } ]
            }
          }
        }
      ],
      { new: true }
    );

    if (!updatedUser) {
      return res.status(403).json({
        status: "false",
        message: "Insufficient likes or super likes. Please upgrade your plan.",
      });
    }

    const leftLikes = updatedUser.remainingLikes;
    const leftSuperLikes = updatedUser.remainingSuperLikes;

    const existingLike = await Like.findOne({ likedTo });

    if (existingLike) {
      await Like.updateOne(
        { likedTo },
        {
          $set: {
            like: (existingLike.like || 0) + like,
            superLike: (existingLike.superLike || 0) + superLike
          },
          $addToSet: { likedBy }
        }
      );
    } else {
      await Like.create({
        likedTo,
        likedBy: [likedBy],
        like,
        superLike
      });
    }

    const likeDoc = await Like.findOne({ likedTo }).select("_id").lean();
    await User.findByIdAndUpdate(likedBy, {
      lastSwipeAction: {
        actionType: (superLike || 0) > 0 ? "superlike" : "like",
        targetUserId: likedTo,
        referenceType: "like",
        referenceId: likeDoc?._id,
        createdAt: new Date(),
      },
    });

    const mutualLike = await Like.findOne({
      likedTo: likedBy,
      likedBy: { $in: [likedTo] }
    });

    let conversationId = null;
    if (mutualLike) {
      const sortedUsers = [likedBy, likedTo].sort((a, b) => a.toString().localeCompare(b.toString()));
      const existingMatch = await Match.findOne({
        users: sortedUsers,
        isActive: true
      });

      if (!existingMatch) {
        if (!likedBy || !likedTo || likedBy === likedTo) {
          return res.status(400).json({
            status: false,
            message: "Invalid user IDs for match creation",
          });
        }

        const matchType = superLike > 0 ? "super_like" : "regular_like";

        const newMatch = await Match.create({
          users: [likedBy, likedTo],
          initiatedBy: likedBy,
          matchedAt: new Date(),
          matchType: matchType
        });

        let conversation = await Conversation.findOne({
          participants: { $all: [likedBy, likedTo] },
          isActive: true
        });

        if (!conversation) {
          conversation = new Conversation({
            participants: [likedBy, likedTo]
          });
          await conversation.save();
        }

        matched = true;
        matchId = newMatch._id;
        conversationId = conversation._id;
      } else {
        matched = true;
        matchId = existingMatch._id;
        
        let conversation = await Conversation.findOne({
          participants: { $all: [likedBy, likedTo] },
          isActive: true
        });

        if (!conversation) {
          conversation = new Conversation({
            participants: [likedBy, likedTo]
          });
          await conversation.save();
        }
        conversationId = conversation._id;
      }
    }

    return res.status(200).json({
      status: "true",
      message: matched
        ? (superLike > 0 ? "Super Like successful — it's a match!" : "Like successful — it's a match!")
        : (superLike > 0 ? "Super Like registered" : "Like registered"),
      remainingLikes: leftLikes,
      remainingSuperLikes: leftSuperLikes,
      matched,
      matchId,
      conversationId,
      matchType: matched ? (superLike > 0 ? "super_like" : "regular_like") : null
    });

  } catch (error) {
    console.error("Error in likeCount:", error.message);
    return res.status(500).json({
      status: "false",
      message: "Server error",
      error: error.message
    });
  }
};