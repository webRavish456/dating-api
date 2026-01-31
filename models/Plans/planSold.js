import mongoose from "mongoose";


const planSoldSchema=new mongoose.Schema({
     planId:{type:mongoose.Schema.Types.ObjectId,
        ref:"Plans"},
        userId:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"User"
        },
       
},
 {timestamps:true}
)

const planSold=new mongoose.model("planSold",planSoldSchema)

export default planSold;