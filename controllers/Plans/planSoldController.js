import planSold from "../../models/Plans/planSold.js";
import Plans from "../../models/Plans/plansDetails.js";
import user from "../../models/user.js";
import { getUsageLimitsFromPlan } from "../../utility/planService.js";


export const planSoldToUser = async (req, res) => {
  const data = req.body;
  if (!data.userId || !data.planId) {
    return res.status(401).json({ status: "false", Message: "All the fields are required" });
  }
  const existUser = await user.findById(data.userId);
  if (!existUser) {
    return res.status(401).json({ status: "false", Message: "Invalid User id put correct user id" });
  }
  const existPlan = await Plans.findById(data.planId);
  if (!existPlan) {
    return res.status(401).json({ status: "false", Message: "Invalid Plan id put correct plan id" });
  }

  const limits = getUsageLimitsFromPlan(existPlan);
  await existUser.updateOne({
    remainingLikes: limits.dailyLikes,
    remainingSuperLikes: limits.dailySuperLikes,
    plan: existPlan.planName,
  });

  const plan = new planSold({
    userId: data.userId,
    planId: data.planId,
  });
  await plan.save();
  return res.status(200).json({ status: "true", Message: "Received and plan updated in user" });
};


export const planFullDetail = async (req, res) => {
  const planSoldData = await planSold.find();
  const data = [];

  for (let sale of planSoldData) {
    const userDetails = await user.findById(sale.userId).select("name mobile remainingLikes remainingSuperLikes");
    const planDetails = await Plans.findById(sale.planId).select("planName");
    data.push({
      userName: userDetails?.name,
      userPhone: userDetails?.mobile,
      userRemainingLikes: userDetails?.remainingLikes,
      userRemainingSuperLikes: userDetails?.remainingSuperLikes,
      planName: planDetails?.planName,
      PurcasedDate: sale.createdAt.toLocaleDateString(),
    });
  }

  return res.status(200).json({ status: "true", Message: "Received", Data: data });
};


export const userPlanDetails=async(req,res)=>{

}