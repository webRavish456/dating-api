import { likeCount } from "../../controllers/user/LikeController.js";
import express from "express";
import verifyToken from "../../middleware/auth.js";

const likeRouter=express.Router();

likeRouter.post('/like', verifyToken, likeCount);

export default likeRouter;