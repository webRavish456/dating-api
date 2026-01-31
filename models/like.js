import mongoose from "mongoose";

const likeSchema=new mongoose.Schema({

    superLike:{
        type:Number,
        default:0
    },
    like:{
        type:Number,
        default:0
    },
    likedBy:[{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    }],

    likedTo:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    },

},
{timestamps:true}
)


const Like=mongoose.model("Like",likeSchema);


export default Like;