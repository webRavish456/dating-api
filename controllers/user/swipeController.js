import Swipe from "../../models/swipe.js";
import Match from "../../models/match.js";
import User from "../../models/user.js";
import Block from "../../models/block.js";
import Like from "../../models/like.js";
import Conversation from "../../models/conversation.js";
import purchasedPlans from "../../models/Plans/planPurchase.js";
import { getEffectivePlanFeatures } from "../../utility/planService.js";

export const swipeUser = async (req, res) => {
  try {
    const { swiperId, swipedOnId, direction } = req.body;
    const authenticatedUserId = req.user.userId || req.user.id;

    
    
    
    if (!swiperId && direction === "like" && swipedOnId) {
      
      
      const hasPendingLike = await Swipe.findOne({
        swiper: swipedOnId,
        swipedOn: authenticatedUserId,
        direction: "like",
      });

      const hasPendingDirectLike = await Like.findOne({
        likedTo: authenticatedUserId,
        likedBy: { $in: [swipedOnId] }
      });

      
      if (!hasPendingLike && !hasPendingDirectLike) {
        return res.status(404).json({
          status: false,
          message: "No pending like found from this user",
        });
      }

      
      
      let sortedUsers = [authenticatedUserId, swipedOnId].sort((a, b) => a.toString().localeCompare(b.toString()));
      
      
      const existingMatch = await Match.findOne({
        users: sortedUsers,
        isActive: true
      });

      if (existingMatch) {
        return res.status(400).json({
          status: false,
          message: "Users are already matched",
          matchId: existingMatch._id
        });
      }

      
      
      let blockCheckA = await Block.findOne({
        $or: [
          { blocker: authenticatedUserId, blocked: swipedOnId },
          { blocker: swipedOnId, blocked: authenticatedUserId }
        ]
      });

      if (blockCheckA) {
        return res.status(403).json({
          status: false,
          message: "Cannot interact with this user due to a block."
        });
      }

      
      const match = await Match.create({
        users: [authenticatedUserId, swipedOnId],
        initiatedBy: authenticatedUserId,
        matchedAt: new Date(),
        matchType: hasPendingDirectLike ? "regular_like" : "swipe"
      });

      await match.populate("users", "name email profileImages gender age");

      let conversation = await Conversation.findOne({
        participants: { $all: [authenticatedUserId, swipedOnId] },
        isActive: true
      });

      if (!conversation) {
        conversation = new Conversation({
          participants: [authenticatedUserId, swipedOnId]
        });
        await conversation.save();
      }

      
      if (hasPendingLike) {
        await Swipe.deleteMany({
          $or: [
            { swiper: authenticatedUserId, swipedOn: swipedOnId, direction: "like" },
            { swiper: swipedOnId, swipedOn: authenticatedUserId, direction: "like" }
          ]
        });
      }

      if (hasPendingDirectLike) {
        await Like.updateOne(
          { likedTo: authenticatedUserId },
          { $pull: { likedBy: swipedOnId } }
        );
        await Like.updateOne(
          { likedTo: swipedOnId },
          { $pull: { likedBy: authenticatedUserId } }
        );
      }

      return res.status(201).json({
        status: true,
        message: "Match created successfully!",
        match: match,
        conversationId: conversation._id,
      });
    }

    
    if (!swiperId || !swipedOnId || !direction) {
      return res.status(400).json({
        status: false,
        message: "Swiper ID, Swiped On ID, and direction are required",
      });
    }

    if (swiperId !== authenticatedUserId) {
      return res.status(403).json({
        status: false,
        message: "You can only swipe as yourself. SwiperId must match your authenticated user ID",
        yourId: authenticatedUserId,
        providedId: swiperId
      });
    }
    
    if (direction === "like") {
      const hasPendingLike = await Swipe.findOne({
        swiper: swipedOnId,
        swipedOn: authenticatedUserId,
        direction: "like",
      });

      const hasPendingDirectLike = await Like.findOne({
        likedTo: authenticatedUserId,
        likedBy: { $in: [swipedOnId] }
      });

      if (hasPendingLike || hasPendingDirectLike) {
        
        let sortedUsers = [authenticatedUserId, swipedOnId].sort((a, b) => a.toString().localeCompare(b.toString()));
        const existingMatch = await Match.findOne({
          users: sortedUsers,
          isActive: true
        });

        if (existingMatch) {
          return res.status(400).json({
            status: false,
            message: "Users are already matched",
            matchId: existingMatch._id
          });
        }

        
        let blockCheckA = await Block.findOne({
          $or: [
            { blocker: authenticatedUserId, blocked: swipedOnId },
            { blocker: swipedOnId, blocked: authenticatedUserId }
          ]
        });

        if (blockCheckA) {
          return res.status(403).json({
            status: false,
            message: "Cannot interact with this user due to a block."
          });
        }

        
        
        const match = await Match.create({
          users: [authenticatedUserId, swipedOnId],
          initiatedBy: authenticatedUserId,
          matchedAt: new Date(),
          matchType: hasPendingDirectLike ? "regular_like" : "swipe"
        });

        await match.populate("users", "name email profileImages gender age");

        let conversation = await Conversation.findOne({
          participants: { $all: [authenticatedUserId, swipedOnId] },
          isActive: true
        });

        if (!conversation) {
          conversation = new Conversation({
            participants: [authenticatedUserId, swipedOnId]
          });
          await conversation.save();
        }

        
        if (hasPendingLike) {
          await Swipe.deleteMany({
            $or: [
              { swiper: authenticatedUserId, swipedOn: swipedOnId, direction: "like" },
              { swiper: swipedOnId, swipedOn: authenticatedUserId, direction: "like" }
            ]
          });
        }

        if (hasPendingDirectLike) {
          await Like.updateOne(
            { likedTo: authenticatedUserId },
            { $pull: { likedBy: swipedOnId } }
          );
          await Like.updateOne(
            { likedTo: swipedOnId },
            { $pull: { likedBy: authenticatedUserId } }
          );
        }

        return res.status(201).json({
          status: true,
          message: "Match created successfully!",
          match: match,
          conversationId: conversation._id,
        });
      }
    }

    
    if (!swiperId || !swipedOnId || !direction) {
      return res.status(400).json({
        status: false,
        message: "Swiper ID, Swiped On ID, and direction are required",
      });
    }

    if (swiperId !== authenticatedUserId) {
      return res.status(403).json({
        status: false,
        message: "You can only swipe as yourself. SwiperId must match your authenticated user ID",
        yourId: authenticatedUserId,
        providedId: swiperId
      });
    }

    if (!["like", "pass"].includes(direction)) {
      return res.status(400).json({
        status: false,
        message: "Direction must be 'like' or 'pass'",
      });
    }

    if (swiperId === swipedOnId) {
      return res.status(400).json({
        status: false,
        message: "You cannot swipe on yourself",
      });
    }

    const swipedUser = await User.findById(swipedOnId);
    if (!swipedUser) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    if (swipedUser.status !== "Active") {
      return res.status(403).json({
        status: false,
        message: "This user account is not active",
      });
    }

    let blockCheckD = await Block.findOne({
      $or: [
        { blocker: swiperId, blocked: swipedOnId },
        { blocker: swipedOnId, blocked: swiperId }
      ]
    });

    if (blockCheckD) {
      return res.status(403).json({
        status: false,
        message: "You cannot interact with this user due to a block",
      });
    }

    let sortedUsers = [swiperId, swipedOnId].sort((a, b) => a.toString().localeCompare(b.toString()));
    const existingMatch = await Match.findOne({
      users: sortedUsers,
      isActive: true
    });

    if (existingMatch) {
      return res.status(400).json({
        status: false,
        message: "Users are already matched. Cannot swipe on matched users.",
        matchId: existingMatch._id,
        matchType: existingMatch.matchType
      });
    }

    const existingSwipe = await Swipe.findOne({
      swiper: swiperId,
      swipedOn: swipedOnId,
    });

    if (existingSwipe) {
      return res.status(400).json({
        status: false,
        message: "You have already swiped on this user",
        previousSwipe: existingSwipe.direction,
      });
    }

    if (direction === "like") {
      const planFeatures = await getEffectivePlanFeatures(swiperId);
      if (!planFeatures.unlimitedSwipes) {
        const userDoc = await User.findById(swiperId).select("remainingLikes").lean();
        if (!userDoc || (userDoc.remainingLikes !== -1 && userDoc.remainingLikes <= 0)) {
          return res.status(403).json({
            status: false,
            message: "No likes left today. Upgrade your plan or try again tomorrow.",
            remainingLikes: userDoc?.remainingLikes ?? 0,
          });
        }
        await User.findByIdAndUpdate(swiperId, { $inc: { remainingLikes: -1 } });
      }
    }

    const swipe = await Swipe.create({
      swiper: swiperId,
      swipedOn: swipedOnId,
      direction,
    });

    await User.findByIdAndUpdate(swiperId, {
      lastSwipeAction: {
        actionType: direction === "like" ? "like" : "pass",
        targetUserId: swipedOnId,
        referenceType: "swipe",
        referenceId: swipe._id,
        createdAt: swipe.createdAt,
      },
    });

    if (direction === "pass") {
      return res.status(200).json({
        status: true,
        message: "Passed on user",
        swipe,
        match: false,
      });
    }

    if (direction === "like") {
      const reciprocalSwipe = await Swipe.findOne({
        swiper: swipedOnId,
        swipedOn: swiperId,
        direction: "like",
      });

      if (reciprocalSwipe) {
        let sortedUsers = [swiperId, swipedOnId].sort((a, b) => a.toString().localeCompare(b.toString()));
        const existingMatch = await Match.findOne({
          users: sortedUsers,
        });

        if (!existingMatch) {
          if (!swiperId || !swipedOnId || swiperId === swipedOnId) {
            return res.status(400).json({
              status: false,
              message: "Invalid user IDs for match creation",
            });
          }

          const match = await Match.create({
            users: [swiperId, swipedOnId],
            initiatedBy: swiperId,
            matchedAt: new Date(),
            matchType: "swipe"
          });

          await match.populate("users", "name email profileImages gender age");

          let conversation = await Conversation.findOne({
            participants: { $all: [swiperId, swipedOnId] },
            isActive: true
          });

          if (!conversation) {
            conversation = new Conversation({
              participants: [swiperId, swipedOnId]
            });
            await conversation.save();
          }

          return res.status(201).json({
            status: true,
            message: "It's a match!",
            swipe,
            match: true,
            matchData: match,
            conversationId: conversation._id,
          });
        }
      }

      return res.status(200).json({
        status: true,
        message: "Liked user. Waiting for them to like you back.",
        swipe,
        match: false,
      });
    }
  } catch (error) {
    console.error("Swipe error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const getMatches = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;

    const matches = await Match.find({
      users: userId,
      isActive: true,
    })
      .populate("users")
      .sort({ matchedAt: -1 });

    const blockedUsers = await Block.find({
      $or: [
        { blocker: userId },
        { blocked: userId }
      ]
    }).select('blocker blocked');

    const blockedUserIds = new Set();
    blockedUsers.forEach(block => {
      if (block.blocker.toString() === userId) {
        blockedUserIds.add(block.blocked.toString());
      } else {
        blockedUserIds.add(block.blocker.toString());
      }
    });

    const matchedUsersWithConversations = await Promise.all(
      matches.map(async (match) => {
        const otherUser = match.users.find(
          (user) => user._id.toString() !== userId
        );
        
        let conversation = await Conversation.findOne({
          participants: { $all: [userId, otherUser._id] },
          isActive: true
        });

        if (!conversation) {
          conversation = new Conversation({
            participants: [userId, otherUser._id]
          });
          await conversation.save();
        }

        return {
          matchId: match._id,
          user: otherUser,
          matchedAt: match.matchedAt,
          conversationId: conversation._id,
        };
      })
    );

    const matchedUsers = matchedUsersWithConversations
      .filter(match => !blockedUserIds.has(match.user._id.toString()));

    return res.status(200).json({
      status: true,
      count: matchedUsers.length,
      matches: matchedUsers,
    });
  } catch (error) {
    console.error("Error in getMatches:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

export const acceptPendingLike = async (req, res) => {
  try {
    const { targetUserId } = req.body;
    const currentUserId = req.user.userId || req.user.id;

    if (!targetUserId) {
      return res.status(400).json({
        status: false,
        message: "Target user ID is required",
      });
    }

    if (currentUserId === targetUserId) {
      return res.status(400).json({
        status: false,
        message: "You cannot match with yourself",
      });
    }

    
    let sortedUsers = [currentUserId, targetUserId].sort((a, b) => a.toString().localeCompare(b.toString()));
    const existingMatch = await Match.findOne({
      users: sortedUsers,
      isActive: true
    });

    if (existingMatch) {
      return res.status(400).json({
        status: "false",
        message: "Users are already matched",
        matchId: existingMatch._id
      });
    }

    
    const blockCheckD = await Block.findOne({
      $or: [
        { blocker: currentUserId, blocked: targetUserId },
        { blocker: targetUserId, blocked: currentUserId }
      ]
    });

    if (blockCheckD) {
      return res.status(403).json({
        status: "false",
        message: "Cannot interact with this user due to a block."
      });
    }

    
    const hasPendingLike = await Swipe.findOne({
      swiper: targetUserId,
      swipedOn: currentUserId,
      direction: "like",
    });

    const hasPendingDirectLike = await Like.findOne({
      likedTo: currentUserId,
      likedBy: { $in: [targetUserId] }
    });

    if (!hasPendingLike && !hasPendingDirectLike) {
      return res.status(404).json({
        status: false,
        message: "No pending like found from this user",
      });
    }

    
    const match = await Match.create({
      users: [currentUserId, targetUserId],
      initiatedBy: currentUserId,
      matchedAt: new Date(),
      matchType: hasPendingDirectLike ? "regular_like" : "swipe"
    });

    await match.populate("users", "name email profileImages gender age");

    let conversation = await Conversation.findOne({
      participants: { $all: [currentUserId, targetUserId] },
      isActive: true
    });

    if (!conversation) {
      conversation = new Conversation({
        participants: [currentUserId, targetUserId]
      });
      await conversation.save();
    }

    
    if (hasPendingLike) {
      await Swipe.deleteMany({
        $or: [
          { swiper: currentUserId, swipedOn: targetUserId, direction: "like" },
          { swiper: targetUserId, swipedOn: currentUserId, direction: "like" }
        ]
      });
    }

    if (hasPendingDirectLike) {
      await Like.updateOne(
        { likedTo: currentUserId },
        { $pull: { likedBy: targetUserId } }
      );
      await Like.updateOne(
        { likedTo: targetUserId },
        { $pull: { likedBy: currentUserId } }
      );
    }

    return res.status(201).json({
      status: true,
      message: "Match created successfully!",
      match: match,
      conversationId: conversation._id,
    });

  } catch (error) {
    console.error("Accept pending like error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const getPendingLikes = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;

    const activeSubscription = await purchasedPlans.findOne({
      userId,
      status: 'active',
      expiryDate: { $gt: new Date() }
    });

    const hasSeeWhoLikedFeature = activeSubscription?.benefits?.seeWhoLiked === true;

    const swipeLikes = await Swipe.find({
      swipedOn: userId,
      direction: "like",
    }).populate("swiper");

    const directLikes = await Like.find({
      likedTo: userId
    }).populate("likedBy");

    const blockedUsers = await Block.find({
      $or: [
        { blocker: userId },
        { blocked: userId }
      ]
    }).select('blocker blocked');

    const blockedUserIds = new Set();
    blockedUsers.forEach(block => {
      if (block.blocker.toString() === userId) {
        blockedUserIds.add(block.blocked.toString());
      } else {
        blockedUserIds.add(block.blocker.toString());
      }
    });

    const pendingLikes = [];

    for (const swipeLike of swipeLikes) {
      if (blockedUserIds.has(swipeLike.swiper._id.toString())) {
        continue;
      }

      const reciprocalSwipe = await Swipe.findOne({
        swiper: userId,
        swipedOn: swipeLike.swiper._id,
        direction: "like",
      });

      if (!reciprocalSwipe) {
        // check if already matched
        const sortedUsers = [userId, swipeLike.swiper._id].sort((a, b) => a.toString().localeCompare(b.toString()));
        const existingMatch = await Match.findOne({
          users: sortedUsers,
          isActive: true
        });

        if (!existingMatch) {
          pendingLikes.push({
            likeId: swipeLike._id,
            user: swipeLike.swiper,
            likedAt: swipeLike.createdAt,
            likeType: "swipe",
            isSuperLike: false
          });
        }
      }
    }

    for (const directLike of directLikes) {
      for (const likerId of directLike.likedBy) {
        if (blockedUserIds.has(likerId.toString())) {
          continue;
        }

        const reciprocalLike = await Like.findOne({
          likedTo: likerId,
          likedBy: { $in: [userId] }
        });

        if (!reciprocalLike) {
          const existingIndex = pendingLikes.findIndex(item => item.user._id.toString() === likerId.toString());
          
          if (existingIndex === -1) {
            // check if already matched
            const sortedUsers = [userId, likerId].sort((a, b) => a.toString().localeCompare(b.toString()));
            const existingMatch = await Match.findOne({
              users: sortedUsers,
              isActive: true
            });

            if (!existingMatch) {
              const likerUser = await User.findById(likerId);
              if (likerUser) {
                pendingLikes.push({
                  likeId: directLike._id,
                  user: likerUser,
                  likedAt: directLike.createdAt,
                  likeType: "direct",
                  isSuperLike: directLike.superLike > 0
                });
              }
            }
          } else {
            
            if (directLike.superLike > 0 && !pendingLikes[existingIndex].isSuperLike) {
              pendingLikes[existingIndex].isSuperLike = true;
            }
          }
        }
      }
    }

    
    pendingLikes.sort((a, b) => {
      if (a.isSuperLike && !b.isSuperLike) return -1;
      if (!a.isSuperLike && b.isSuperLike) return 1;
      return new Date(b.likedAt) - new Date(a.likedAt);
    });

    if (!hasSeeWhoLikedFeature) {
      return res.status(200).json({
        status: true,
        count: pendingLikes.length,
        message: `${pendingLikes.length} ${pendingLikes.length === 1 ? 'person has' : 'people have'} liked you. Upgrade to see who!`,
        likes: [],
        requiresUpgrade: true,
        feature: "seeWhoLiked"
      });
    }

    return res.status(200).json({
      status: true,
      count: pendingLikes.length,
      likes: pendingLikes,
    });
  } catch (error) {
    console.error("Get pending likes error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const getSwipeHistory = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { direction } = req.query;

    const query = { swiper: userId };
    if (direction) {
      query.direction = direction;
    }

    const swipes = await Swipe.find(query)
      .populate("swipedOn")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      status: true,
      count: swipes.length,
      swipes: swipes.map((swipe) => ({
        swipeId: swipe._id,
        user: swipe.swipedOn,
        direction: swipe.direction,
        swipedAt: swipe.createdAt,
      })),
    });
  } catch (error) {
    console.error("Get swipe history error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const unmatch = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { matchedUserId } = req.body;

    if (!matchedUserId) {
      return res.status(400).json({
        status: false,
        message: "Matched User ID is required",
      });
    }

    let sortedUsers = [userId, matchedUserId].sort((a, b) => a.toString().localeCompare(b.toString()));
    const match = await Match.findOneAndUpdate(
      {
        users: sortedUsers,
        isActive: true,
      },
      { isActive: false },
      { new: true }
    );

    if (!match) {
      return res.status(404).json({
        status: false,
        message: "Match not found",
      });
    }

    return res.status(200).json({
      status: true,
      message: "Unmatched successfully",
    });
  } catch (error) {
    console.error("Unmatch error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

export const checkMatch = async (req, res) => {
  try {
    const { userId, otherUserId } = req.query;

    if (!userId || !otherUserId) {
      return res.status(400).json({
        status: false,
        message: "Both user IDs are required",
      });
    }

    let sortedUsers = [userId, otherUserId].sort((a, b) => a.toString().localeCompare(b.toString()));
    const match = await Match.findOne({
      users: sortedUsers,
      isActive: true,
    });

    if (match) {
      let conversation = await Conversation.findOne({
        participants: { $all: [userId, otherUserId] },
        isActive: true
      });

      if (!conversation) {
        conversation = new Conversation({
          participants: [userId, otherUserId]
        });
        await conversation.save();
      }

      return res.status(200).json({
        status: true,
        isMatched: true,
        message: "Users are matched",
        matchedAt: match.matchedAt,
        matchId: match._id,
        conversationId: conversation._id,
      });
    }

    return res.status(200).json({
      status: true,
      isMatched: false,
      message: "Users are not matched",
    });
  } catch (error) {
    console.error("Check match error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
