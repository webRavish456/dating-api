import Plans from "../../models/Plans/plansDetails.js";
import { insertPlans, showPlans } from "../../controllers/Plans/planDetailsController.js";
import express from "express";
import { planFullDetail, planSoldToUser } from "../../controllers/Plans/planSoldController.js";

const planRouter=express.Router();


planRouter.post('/insertPlans',insertPlans);
planRouter.get('/showPlans',showPlans);
planRouter.post('/buyPlans',planSoldToUser);   
planRouter.get('/planDetails',planFullDetail); 

export default planRouter;