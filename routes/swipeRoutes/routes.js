import express from "express";
import verifyToken from "../../middleware/auth.js";
import checkUserStatus from "../../middleware/userStatus.js";
import {
  swipeUser,
  getMatches,
  getPendingLikes,
  getSwipeHistory,
  unmatch,
  checkMatch,
  acceptPendingLike,
} from "../../controllers/user/swipeController.js";
import { getHomeFeed } from "../../controllers/user/homeFeedController.js";
import {
  unswipeUser,
  clearAllSwipes,
  getSwipedUsers,
  undoLastSwipe
} from "../../controllers/user/unswipeController.js";

const router = express.Router();

router.get("/home-feed", verifyToken, checkUserStatus, getHomeFeed);
router.post("/swipe", verifyToken, checkUserStatus, swipeUser);
router.post("/unswipe", verifyToken, checkUserStatus, unswipeUser);
router.post("/swipe/undo-last", verifyToken, checkUserStatus, undoLastSwipe);
router.delete("/swipes/clear", verifyToken, checkUserStatus, clearAllSwipes);
router.get("/swiped-users", verifyToken, checkUserStatus, getSwipedUsers);
router.get("/swipe/matches", verifyToken, checkUserStatus, getMatches);
router.get("/swipe/likes", verifyToken, checkUserStatus, getPendingLikes);
router.get("/swipe/history", verifyToken, checkUserStatus, getSwipeHistory);
router.post("/swipe/unmatch", verifyToken, checkUserStatus, unmatch);
router.get("/swipe/check-match", verifyToken, checkUserStatus, checkMatch);
router.post("/swipe/accept-pending-like", verifyToken, checkUserStatus, acceptPendingLike);

export default router;
