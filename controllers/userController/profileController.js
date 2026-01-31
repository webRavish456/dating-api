import UserModel from "../../models/user.js";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import Block from "../../models/block.js";

/**
 * USER CONTROLLER - Regular dating app user operations
 * These functions are for users managing their own profiles and interactions
 */

/**
 * Register a new user
 */
export const addUser = async (req, res) => {
  try {
    let {
      name,
      email,
      password,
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
      about,
      status,
      plan,
      profileImages,
      address,
      lookingFor,
      ageRange
    } = req.body;

    if (!name || !email || !password || !currentRelationship || !distancePreference || !gender || !dob || !mobile || !interestedIn) {
      return res.status(400).json({ status: false, message: "Please Fill All the mandatory Data (name, email, password, gender, dob, mobile, interestedIn, distancePreference, currentRelationship)" });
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

    const existingUser = await UserModel.findOne({ 
      $or: [{ mobile }, { email: email.toLowerCase().trim() }] 
    });
    
    if (existingUser) {
      if (existingUser.mobile === mobile) {
        return res.status(409).json({ status: false, message: "User is already Registered With this phone number" });
      }
      if (existingUser.email === email.toLowerCase().trim()) {
        return res.status(409).json({ status: false, message: "User is already Registered With this email" });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const registeredUser = await UserModel.create({
      name,
      email: email.toLowerCase().trim(),
      password: hashedPassword,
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
      about,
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
      _id: { $ne: userId },
      status: "Active"  // Only show active users
    };
    
    if (userAgeRange && userAgeRange.min && userAgeRange.max) {
      const currentYear = new Date().getFullYear();
      const minDob = new Date(currentYear - userAgeRange.max, 0, 1);
      const maxDob = new Date(currentYear - userAgeRange.min, 11, 31);
      filter.dob = { $gte: minDob, $lte: maxDob };
    }
    
    const userData = await UserModel.find(filter);
    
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
    
    const filteredUserData = userData.filter(user => 
      !blockedUserIds.has(user._id.toString())
    );
    
    let data = [];
    
    for (let user of filteredUserData) {
      const name = user.name;
      const birthDate = new Date(user.dob);
      const ageDiffMs = Date.now() - birthDate.getTime();
      const ageDate = new Date(ageDiffMs);
      const age = Math.abs(ageDate.getUTCFullYear() - 1970);
      const hobby = user.hobby;
      const relationshistatus = user.currentRelationship;
      const address = user.address;
      
      const profileImage = user.profileImage || null;
      const pictures = Array.isArray(user.pictures) && user.pictures.length > 0
        ? user.pictures
        : [];
      const gender = user.gender;

      data.push({
        userId: user._id,
        name: name,
        hobby: hobby,
        Age: age,
        profileImage: profileImage,
        pictures: pictures,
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

/**
 * Update user's own profile
 * Accepts all form data as key-value pairs from req.body
 */
export const updateProfile = async (req, res) => {
  try {
    const userDetails = req.body;
    const id = userDetails.id || userDetails._id;

    if (!id) {
      return res.status(400).json({ 
        status: false, 
        message: "User ID is required" 
      });
    }

    const excludedFields = ['id', '_id', 'password', 'createdAt', 'updatedAt', 'buyingHistory'];
    
    const updateData = {};
    
    for (const [key, value] of Object.entries(userDetails)) {
      if (excludedFields.includes(key)) {
        continue;
      }

      if (key === 'email' && value !== undefined) {
        updateData.email = typeof value === 'string' ? value.toLowerCase().trim() : value;
      } else if (key === 'dob' && value !== undefined) {
        updateData.dob = new Date(value);
      } else if (key === 'address' && value !== undefined) {
        if (typeof value === 'object' && value !== null) {
          const existingUser = await UserModel.findById(id).select('address');
          updateData.address = {
            ...(existingUser?.address || {}),
            ...value
          };
        } else {
          updateData.address = value;
        }
      } else if (key === 'ageRange' && value !== undefined) {
        if (typeof value === 'object' && value !== null) {
          const existingUser = await UserModel.findById(id).select('ageRange');
          updateData.ageRange = {
            ...(existingUser?.ageRange || {}),
            ...value
          };
        } else {
          updateData.ageRange = value;
        }
      } else if (value !== undefined && value !== null && value !== '') {
        updateData[key] = value;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ 
        status: false, 
        message: "No fields to update" 
      });
    }

    const updatedUser = await UserModel.findByIdAndUpdate(
      { _id: id }, 
      { $set: updateData },
      { new: true, runValidators: true }
    ).select("-password");

    if (!updatedUser) {
      return res.status(404).json({ 
        status: false, 
        message: "User not found" 
      });
    }

    res.status(200).json({ 
      status: true, 
      message: "Profile updated successfully",
      data: updatedUser
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    res.status(500).json({ 
      status: false, 
      message: "Error updating profile", 
      error: error.message 
    });
  }
};

/**
 * Filter users based on preferences
 */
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
      _id: { $ne: userId },
      status: "Active"  // Only show active users
    };

    if (gender) filter.gender = gender;

    const filteredUsers = await UserModel.find(filter);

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

    const availableUsers = filteredUsers.filter(user => 
      !blockedUserIds.has(user._id.toString())
    );

    if (availableUsers.length === 0) {
      return res.status(404).json({
        status: false,
        message: "No users found matching your filters"
      });
    }

    let data = [];
    
    for (let user of availableUsers) {
      const name = user.name;
      const birthDate = new Date(user.dob);
      const ageDiffMs = Date.now() - birthDate.getTime();
      const ageDate = new Date(ageDiffMs);
      const age = Math.abs(ageDate.getUTCFullYear() - 1970);
      const hobby = user.hobby;
      const relationshistatus = user.currentRelationship;
      const address = user.address;
      
      const profileImage = user.profileImage || null;
      const pictures = Array.isArray(user.pictures) && user.pictures.length > 0
        ? user.pictures
        : [];
      const gender = user.gender;

      data.push({
        userId: user._id,
        name: name,
        hobby: hobby,
        Age: age,
        profileImage: profileImage,
        pictures: pictures,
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
