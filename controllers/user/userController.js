import UserModel from "../../models/user.js";
import mongoose from "mongoose";
import {
  isCloudinaryConfigured,
  processProfileImage,
  processPictures
} from "../../utility/cloudinaryService.js";
import User from "../../models/user.js";
export const addUser = async (req, res) => {
  try {
    let {
      name,
      email,
      gender,
      dob,
      mobile,
      interestedIn,
      remainingLikes,
      remainingSuperLikes,
      distancePreference,
      currentRelationship,
      height,
      job,
      education,
      hobby,
      status,
      plan,
      profileImages,
      address,
      lookingFor,
      ageRange

    } = req.body;

    if (!name || !currentRelationship || !distancePreference || !gender || !dob || !mobile || !interestedIn) {
      return res.status(400).json({ status: false, message: "Please Fill All the mandatory Data" });
    }

    if (!mobile.startsWith("+91-")) {
      mobile = "+91-" + mobile;
    }

    let dobIST = new Date(dob);
    const dobParts = dob.split("-");
    if (dobParts.length === 3) {
      const [year, month, day] = dobParts.map(Number);
      dobIST = new Date(Date.UTC(year, month - 1, day, 5, 30));
    }

    const userRegistered = await UserModel.findOne({ mobile });
    if (userRegistered) {
      return res.status(409).json({ status: false, message: "User is already Registered With this phone number please go to login page" });
    }

    const registeredUser = await UserModel.create({
      name,
      email,
      gender,
      dob: dobIST,
      mobile,
      interestedIn,
      distancePreference,
      currentRelationship,
      height,
      job,
      education,
      hobby,
      status,
      plan,
      remainingLikes,
      remainingSuperLikes,
      profileImages,
      address,
      lookingFor,
      ageRange

    });

    return res.status(200).json({
      status: true,
      user_id: registeredUser._id,
      message: "User registered successfully.",
    });

  } catch (error) {
    console.error("User registration error:", error);
    return res.status(500).json({ status: false, message: "Internal server error" });
  }
};


export const showUsers = async (req, res) => {
  try {
    const { userId } = req.body;
    
    if (!userId) {
      return res.status(400).json({ status: false, message: "User ID is required" });
    }
    
    const userDetails = await UserModel.findById({ _id: userId });
    
    if (!userDetails) {
      return res.status(404).json({ status: false, message: "User not found" });
    }
    
    const userInterestedIn = userDetails.interestedIn;
    const userAgeRange = userDetails.ageRange;
    const userDistancePreference = userDetails.distancePreference;
    
    let filter = { 
      gender: userInterestedIn,
      _id: { $ne: userId }
    };
    
    if (userAgeRange && userAgeRange.min && userAgeRange.max) {
      const currentYear = new Date().getFullYear();
      const minDob = new Date(currentYear - userAgeRange.max, 0, 1);
      const maxDob = new Date(currentYear - userAgeRange.min, 11, 31);
      filter.dob = { $gte: minDob, $lte: maxDob };
    }

    const userData = await UserModel.find(filter);
    
    let data = [];
    
    for (let user of userData) {
      const name = user.name;
      const birthDate = new Date(user.dob);
      const ageDiffMs = Date.now() - birthDate.getTime();
      const ageDate = new Date(ageDiffMs);
      const age = Math.abs(ageDate.getUTCFullYear() - 1970);
      const hobby = user.hobby;
      const relationshistatus = user.currentRelationship;
      const address = user.address;
      
      const profileImages = Array.isArray(user.profileImages) && user.profileImages.length > 0
        ? user.profileImages
        : [];
      const gender = user.gender;

      data.push({
        userId: user._id,
        name: name,
        hobby: hobby,
        Age: age,
        profileImages: profileImages,
        RelationShipstatus: relationshistatus,
        gender: gender,
        Address: address
      });
    }

    return res.status(200).json({
      status: true,
      Message: "Data Fetched Successfully",
      Data: data
    });
    
  } catch (error) {
    console.error("Show Users Error:", error);
    res.status(500).json({ status: false, message: "Server error" });
  }
};

export const userManagement=async(req,res)=>{
  const userManagaement=await UserModel.find().select(" _id name age email address.city status createdAt");


  let data=[];
  for (let user of userManagaement){
    const joinedDate=user.createdAt.toLocaleDateString();
    data.push({
      userId:user?._id,
       userName:user?.name,
       userMail:user?.email,
       userAge:user?.age,
       userCity:user?.address.city,
       userstatus:user?.status,
       userJoinedOn:joinedDate,
    })
   
  }
  res.status(200).json({status:"true",Message:"Data Fetched Successfully",Data:data})

}


export const showUserDetails=async(req,res)=>{
  const {userId}=req.body;
  const details=await UserModel.findOne({_id:userId})
  if(!details){
    return res.status(401).json({status: false, Message:"User Does No exist search Again"});
  }
  return res.status(200).json({status: true, Message:"Recieved",Data:details});
}

/*

export const deleteUser=async(req,res)=>{
  const{userId}=req.body
  const user=await UserModel.findOneAndDelete({_id:userId});
   if(!user){
    return res.status(401).json({status: false, Message:"User Does No exist search Again"});
  }
  return res.status(200).json({status: true, Message:"User Deleted Successfully"});
}
  
*/


export const deleteUser = async (req, res)=> {
  try {
     const userId = req.user.userId || req.user.id;

    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "user does not exist"
      });
    }

    if (user.isDeactivated && user.scheduledDeletionAt) {
      const daysLeft = Math.max(0, Math.ceil((user.scheduledDeletionAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
      return res.status(200).json({
        status: true,
        message: "Your account is already deactivated and scheduled for deletion.",
        scheduledDeletionAt: user.scheduledDeletionAt,
        daysUntilDeletion: daysLeft
      });
    }

    const now = new Date();
    const deletionDate = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000);

    user.status = "Deactivated";
    user.isDeactivated = true;
    user.deactivatedAt = now;
    user.scheduledDeletionAt = deletionDate;
    await user.save();

    return res.status(200).json({
      status: true,
      message: "Your account has been deactivated. It will be permanently deleted in 21 days unless you contact support to reactivate it.",
      scheduledDeletionAt: deletionDate
    })

  } catch (error) {
    console.error("error deleting user:", error);
    return res.status(500).json({
      status: false,
      message: "an error while deleting the user",
    });
  }
}

export const debugDeleteUser = async (req, res) => {
  try {
    if (process.env.ENABLE_DEBUG_DELETE !== 'true') {
      return res.status(403).json({
        status: false,
        message: "debug delete route is disabled. Set ENABLE_DEBUG_DELETE=true to enable it."
      });
    }

    const userId = req.user.userId || req.user.id;

    const user = await UserModel.findOneAndDelete({ _id: userId });

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "user does not exist"
      });
    }

    return res.status(200).json({
      status: true,
      message: "user permanently deleted via debug route"
    });

  } catch (error) {
    console.error("uebug delete error:", error);
    return res.status(500).json({
      status: false,
      message: "urror deleting user via debug route"
    });
  }
};


export const updateProfile = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    let requestBody = req.body;

    if (!isCloudinaryConfigured()) {
      if (req.files && (req.files.profileImage || req.files.pictures)) {
        return res.status(500).json({
          status: false,
          message: "File upload service is not configured",
        });
      }
    }

    if (req.files) {
      if (req.files.profileImage && req.files.profileImage.length > 0) {
        const profileImageFile = req.files.profileImage[0];

        if (!profileImageFile.mimetype || !profileImageFile.mimetype.startsWith('image/')) {
          return res.status(400).json({
            status: false,
            message: "Invalid file type. Only image files are allowed for profile image",
          });
        }

        if (!profileImageFile.buffer || profileImageFile.buffer.length === 0) {
          return res.status(400).json({
            status: false,
            message: "Invalid image file. File buffer is empty",
          });
        }

        const result = await processProfileImage(profileImageFile.buffer, {
          folder: 'dating-app/profiles'
        });

        if (!result.success) {
          return res.status(500).json({
            status: false,
            message: result.error || "Failed to upload profile image",
          });
        }

        requestBody.profileImage = result.url;
      }

      if (req.files.pictures && req.files.pictures.length > 0) {
        const validPictures = [];
        const invalidPictures = [];

        for (const pictureFile of req.files.pictures) {
          if (!pictureFile.mimetype || !pictureFile.mimetype.startsWith('image/')) {
            invalidPictures.push(pictureFile.originalname || 'unknown');
            continue;
          }

          if (!pictureFile.buffer || pictureFile.buffer.length === 0) {
            invalidPictures.push(pictureFile.originalname || 'unknown');
            continue;
          }

          validPictures.push(pictureFile.buffer);
        }

        if (invalidPictures.length > 0) {
          return res.status(400).json({
            status: false,
            message: `Invalid image files: ${invalidPictures.join(', ')}. Only valid image files are allowed`,
          });
        }

        if (validPictures.length === 0) {
          return res.status(400).json({
            status: false,
            message: "No valid image files found",
          });
        }

        const result = await processPictures(validPictures, {
          folder: 'dating-app/pictures'
        });

        if (!result.success) {
          return res.status(500).json({
            status: false,
            message: result.error || "Failed to upload pictures",
          });
        }

        if (!requestBody.pictures) {
          requestBody.pictures = [];
        } else if (!Array.isArray(requestBody.pictures)) {
          requestBody.pictures = [requestBody.pictures];
        }

        requestBody.pictures.push(...result.urls);
      }
    }

    if (requestBody.profileImage && typeof requestBody.profileImage === 'string') {
      const result = await processProfileImage(requestBody.profileImage, {
        folder: 'dating-app/profiles'
      });

      if (!result.success) {
        return res.status(400).json({
          status: false,
          message: result.error || "Failed to process profile image",
        });
      }

      requestBody.profileImage = result.url;
    }

    if (requestBody.pictures && Array.isArray(requestBody.pictures)) {
      const result = await processPictures(requestBody.pictures, {
        folder: 'dating-app/pictures'
      });

      if (!result.success) {
        return res.status(400).json({
          status: false,
          message: result.error || "Failed to process pictures",
        });
      }

      requestBody.pictures = result.urls;
    }

    const directFields = Object.keys(requestBody).filter(key => key !== 'field' && key !== 'value');

    if (directFields.length > 0 && !requestBody.field) {

      const user = await UserModel.findById(userId);

      if (!user) {
        return res.status(404).json({
          status: false,
          message: "User not found",
        });
      }

      let updatedFields = [];

      for (const fieldName of directFields) {
        const value = requestBody[fieldName];

        switch (fieldName) {
          case "name":
            if (!value || value.trim().length < 2) {
              return res.status(400).json({
                status: false,
                message: "Name must be at least 2 characters long",
              });
            }
            user.name = value.trim();
            updatedFields.push("name");
            break;

          case "age":
            break;

          case "dob":
            const dobDate = new Date(value);
            const today = new Date();
            const calculatedAge = today.getFullYear() - dobDate.getFullYear();

            if (calculatedAge < 18) {
              return res.status(400).json({
                status: false,
                message: "You must be at least 18 years old",
              });
            }

            if (calculatedAge > 100) {
              return res.status(400).json({
                status: false,
                message: "Invalid date of birth",
              });
            }

            user.dob = dobDate;
            updatedFields.push("dob");
            break;

          case "gender":
            const validGenders = ["male", "female", "other"];
            if (!validGenders.includes(value.toLowerCase())) {
              return res.status(400).json({
                status: false,
                message: "Invalid gender. Must be male, female, or other",
              });
            }
            user.gender = value.toLowerCase();
            updatedFields.push("gender");
            break;

          case "interestedIn":
            const validOptions = ["male", "female", "everyone"];
            const interests = Array.isArray(value) ? value : [value];

            for (const interest of interests) {
              if (!validOptions.includes(interest.toLowerCase())) {
                return res.status(400).json({
                  status: false,
                  message: "Invalid option. Must be male, female, or everyone",
                });
              }
            }
            user.interestedIn = interests.map(i => i.toLowerCase());
            updatedFields.push("interestedIn");
            break;

          case "profileImage":
            user.profileImage = value;
            updatedFields.push("profileImage");
            break;

          case "email":
            user.email = value.toLowerCase().trim();
            updatedFields.push("email");
            break;

          case "address":
            user.address = value;
            updatedFields.push("address");
            break;

          case "height":
            user.height = value;
            updatedFields.push("height");
            break;

          case "job":
            user.job = value;
            updatedFields.push("job");
            break;
 
          case "education":
            user.education = value;
            updatedFields.push("education");
            break;

          case "about":
            user.about = value;
            updatedFields.push("about");
            break;

          case "hobby":
            user.hobby = Array.isArray(value) ? value : [value];
            updatedFields.push("hobby");
            break;

          case "lookingFor":
            user.lookingFor = Array.isArray(value) ? value : [value];
            updatedFields.push("lookingFor");
            break;

          case "currentRelationship":
            user.currentRelationship = value;
            updatedFields.push("currentRelationship");
            break;

          case "distancePreference":
            user.distancePreference = value;
            updatedFields.push("distancePreference");
            break;

          case "ageRange":
            if (value.min && value.max) {
              user.ageRange = value;
              updatedFields.push("ageRange");
            } else {
              return res.status(400).json({
                status: false,
                message: "Age range must have min and max values",
              });
            }
            break;

          case "pictures":
            user.pictures = Array.isArray(value) ? value : [value];
            updatedFields.push("pictures");
            break;

          case "profileImages":
            user.profileImages = Array.isArray(value) ? value : [value];
            updatedFields.push("profileImages");
            break;

          default:
            break;
        }
      }

      await user.save();

      const requiredFields = ['name', 'dob', 'gender', 'interestedIn'];
      const allFieldsFilled = requiredFields.every(f => {
        if (Array.isArray(user[f])) {
          return user[f] && user[f].length > 0;
        }
        return !!user[f];
      });

      if (allFieldsFilled && user.status === "Incomplete") {
        user.status = "Active";
        await user.save();
      }

      const age = user.dob
        ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : null;

      const city = user.address?.city || "";
      const userData = {
        _id: user._id,
        name: user.name,
        gender: user.gender,
        dob: user.dob,
        age: age,
        mobile: user.mobile,
        email: user.email,
        interestedIn: user.interestedIn || [],
        lookingFor: user.lookingFor || [],
        distancePreference: user.distancePreference,
        currentRelationship: user.currentRelationship,
        height: user.height,
        job: user.job,
        education: user.education,
        hobby: user.hobby || [],
        ageRange: user.ageRange,
        address: user.address || {},
        profileImage: user.profileImage,
        pictures: user.pictures || [],
        remainingLikes: user.remainingLikes,
        remainingSuperLikes: user.remainingSuperLikes,
        plan: user.plan,
        status: user.status,
        banType: user.banType,
        banReason: user.banReason,
        banExpiresAt: user.banExpiresAt,
        bannedAt: user.bannedAt,
        bannedBy: user.bannedBy,
        buyingHistory: user.buyingHistory || [],
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        distance: city ? city : "Nearby",
        profileComplete: user.status === "Active",
      };

      return res.status(200).json({
        status: true,
        message: `${updatedFields.join(', ')} updated successfully`,
        data: userData,
      });
    }

    const { field, value } = requestBody;

    if (field && value !== undefined) {
      const user = await UserModel.findById(userId);

      if (!user) {
        return res.status(404).json({
          status: false,
          message: "User not found",
        });
      }

      switch (field) {
        case "name":
          if (!value || value.trim().length < 2) {
            return res.status(400).json({
              status: false,
              message: "Name must be at least 2 characters long",
            });
          }
          user.name = value.trim();
          break;

        case "dob":
          const dobDate = new Date(value);
          const today = new Date();
          const age = today.getFullYear() - dobDate.getFullYear();
          
          if (age < 18) {
            return res.status(400).json({
              status: false,
              message: "You must be at least 18 years old",
            });
          }

          if (age > 100) {
            return res.status(400).json({
              status: false,
              message: "Invalid date of birth",
            });
          }

          user.dob = dobDate;
          break;

        case "gender":
          const validGenders = ["male", "female", "other"];
          if (!validGenders.includes(value.toLowerCase())) {
            return res.status(400).json({
              status: false,
              message: "Invalid gender. Must be male, female, or other",
            });
          }
          user.gender = value.toLowerCase();
          break;

        case "interestedIn":
          const validOptions = ["male", "female", "everyone"];
          const interests = Array.isArray(value) ? value : [value];
          
          for (const interest of interests) {
            if (!validOptions.includes(interest.toLowerCase())) {
              return res.status(400).json({
                status: false,
                message: "Invalid option. Must be male, female, or everyone",
              });
            }
          }
          user.interestedIn = interests.map(i => i.toLowerCase());
          break;

        case "profileImage":
          user.profileImage = value;
          break;

        case "email":
          user.email = value.toLowerCase().trim();
          break;

        case "address":
          user.address = value;
          break;

        case "height":
          user.height = value;
          break;

        case "job":
          user.job = value;
          break;

        case "education":
          user.education = value;
          break;

        case "hobby":
          user.hobby = Array.isArray(value) ? value : [value];
          break;

        case "lookingFor":
          user.lookingFor = Array.isArray(value) ? value : [value];
          break;

        case "currentRelationship":
          user.currentRelationship = value;
          break;

        case "distancePreference":
          user.distancePreference = value;
          break;

        case "ageRange":
          if (value.min && value.max) {
            user.ageRange = value;
          } else {
            return res.status(400).json({
              status: false,
              message: "Age range must have min and max values",
            });
          }
          break;

        case "pictures":
          user.pictures = Array.isArray(value) ? value : [value];
          break;

        case "profileImages":
          user.profileImages = Array.isArray(value) ? value : [value];
          break;

        default:
          return res.status(400).json({
            status: false,
            message: `Invalid field: ${field}`,
          });
      }

      await user.save();

      const requiredFields = ['name', 'dob', 'gender', 'interestedIn'];
      const allFieldsFilled = requiredFields.every(f => {
        if (Array.isArray(user[f])) {
          return user[f] && user[f].length > 0;
        }
        return !!user[f];
      });

      if (allFieldsFilled && user.status === "Incomplete") {
        user.status = "Active";
        await user.save();
      }

      const age = user.dob 
        ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) 
        : null;

      const city = user.address?.city || "";

      const userData = {
        _id: user._id,
        name: user.name,
        gender: user.gender,
        dob: user.dob,
        age: age,
        mobile: user.mobile,
        email: user.email,
        interestedIn: user.interestedIn || [],
        lookingFor: user.lookingFor || [],
        distancePreference: user.distancePreference,
        currentRelationship: user.currentRelationship,
        height: user.height,
        job: user.job,
        education: user.education,
        hobby: user.hobby || [],
        ageRange: user.ageRange,
        address: user.address || {},
        profileImage: user.profileImage,
        pictures: user.pictures || [],
        remainingLikes: user.remainingLikes,
        remainingSuperLikes: user.remainingSuperLikes,
        plan: user.plan,
        status: user.status,
        banType: user.banType,
        banReason: user.banReason,
        banExpiresAt: user.banExpiresAt,
        bannedAt: user.bannedAt,
        bannedBy: user.bannedBy,
        buyingHistory: user.buyingHistory || [],
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        distance: city ? city : "Nearby",
        profileComplete: user.status === "Active",
      };

      return res.status(200).json({
        status: true,
        message: `${field} updated successfully`,
        data: userData,
      });
    }

    const {
      name,
      email,
      gender,
      dob,
      interestedIn,
      distancePreference,
      currentRelationship,
      height,
      job,
      education,
      hobby,
      profileImages,
      address,
      lookingFor,
      ageRange
    } = req.body;

    const user = await UserModel.findById(userId);
    
    if (!user) {
      return res.status(404).json({ 
        status: false, 
        message: "User not found" 
      });
    }

    const updateData = {};
    
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (gender) updateData.gender = gender;
    if (dob) {
      const dobIST = new Date(dob);
      const dobParts = dob.split("-");
      if (dobParts.length === 3) {
        const [year, month, day] = dobParts.map(Number);
        updateData.dob = new Date(Date.UTC(year, month - 1, day, 5, 30));
      } else {
        updateData.dob = dobIST;
      }
    }
    if (interestedIn) updateData.interestedIn = interestedIn;
    if (distancePreference) updateData.distancePreference = distancePreference;
    if (currentRelationship) updateData.currentRelationship = currentRelationship;
    if (height) updateData.height = height;
    if (job) updateData.job = job;
    if (education) updateData.education = education;
    if (hobby) updateData.hobby = hobby;
    if (profileImages) updateData.profileImages = profileImages;
    if (address) updateData.address = address;
    if (lookingFor) updateData.lookingFor = lookingFor;
    if (ageRange) updateData.ageRange = ageRange;

    const updatedUser = await UserModel.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    const isProfileComplete = !!(
      updatedUser.name && 
      updatedUser.gender && 
      updatedUser.dob && 
      updatedUser.interestedIn && 
      updatedUser.interestedIn.length > 0
    );

    return res.status(200).json({
      status: true,
      message: "Profile updated successfully",
      data: {
        user: updatedUser,
        isProfileComplete
      }
    });

  } catch (error) {
    console.error("Update Profile Error:", error);
    return res.status(500).json({ 
      status: false, 
      message: "Failed to update profile",
      error: error.message 
    });
  }
};

export const filterUser = async (req, res) => {
  try {
    const { userId, ageRange, gender, interestedIn, distancePreference } = req.body;

    if (!userId) {
      return res.status(400).json({ status: false, message: "User ID is required" });
    }

    if (!ageRange || !ageRange.min || !ageRange.max) {
      return res.status(400).json({ status: false, message: "Age range is required" });
    }

    const updateData = {};
    if (ageRange) updateData.ageRange = ageRange;
    if (gender) updateData.interestedIn = gender;
    if (distancePreference) updateData.distancePreference = distancePreference;

    await UserModel.updateOne({ _id: userId }, updateData);

    const currentYear = new Date().getFullYear();
    const minDob = new Date(currentYear - ageRange.max, 0, 1);
    const maxDob = new Date(currentYear - ageRange.min, 11, 31);

    const filter = {
      dob: { $gte: minDob, $lte: maxDob },
      _id: { $ne: userId }
    };

    if (gender) filter.gender = gender;

    const filteredUsers = await UserModel.find(filter);

    if (filteredUsers.length === 0) {
      return res.status(404).json({
        status: false,
        message: "No users found matching your filters"
      });
    }

    let data = [];
    
    for (let user of filteredUsers) {
      const name = user.name;
      const birthDate = new Date(user.dob);
      const ageDiffMs = Date.now() - birthDate.getTime();
      const ageDate = new Date(ageDiffMs);
      const age = Math.abs(ageDate.getUTCFullYear() - 1970);
      const hobby = user.hobby;
      const relationshistatus = user.currentRelationship;
      const address = user.address;
      
      const profileImages = Array.isArray(user.profileImages) && user.profileImages.length > 0
        ? user.profileImages
        : [];
      const gender = user.gender;

      data.push({
        userId: user._id,
        name: name,
        hobby: hobby,
        Age: age,
        profileImages: profileImages,
        RelationShipstatus: relationshistatus,
        gender: gender,
        Address: address
      });
    }

    return res.status(200).json({
      status: true,
      message: "Filter preferences updated and users fetched successfully",
      data: data
    });

  } catch (error) {
    console.error("Filter User Error:", error);
    res.status(500).json({ status: false, message: "Server error" });
  }
};