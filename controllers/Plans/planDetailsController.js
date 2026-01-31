import Plans from "../../models/Plans/plansDetails.js";

export const insertPlans=async(req,res)=>{
    const plansData=req.body;
    console.log(plansData.planDetails.likes);

    if(!plansData.planName || !plansData.planPrice || !plansData.planDetails ){
        return res.status(401).json({status:"false",Message:"All fields are required"});
    }


    //nsole.log(plansData);
    let plans = await new Plans({
        planName:plansData.planName,
        planPrice:plansData.planPrice,
        planDetail:plansData.planDetails,
        //planDescription:plansData.description
    })
    plans.save();

    if(plans){
        return res.status(200).json({status:"true",Message:"Plan Inserted Successfully"});
    }
    else{
        return res.status(401).json({status:"false",Message:"Plan insertion falied Some error occured"});
    }

   
}


export const showPlans=async(req,res)=>{
    const planDetails=await Plans.find();

    console.log(planDetails);

    return res.status(200).json({status:"true",Message:"Plans Fetched Successfully",Data:planDetails});
}