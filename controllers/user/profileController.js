import mongoose from "mongoose";
import User from "../../models/user.js";
import Block from "../../models/block.js";
import Like from "../../models/like.js";
import Match from "../../models/match.js";
import {
  uploadToCloudinary,
  uploadMultipleToCloudinary,
  deleteFromCloudinary,
  extractPublicId,
  isCloudinaryConfigured
} from "../../utility/cloudinaryService.js";

export const updateProfile = async (req, res) => {
  try {
    const userId = req.userId;
    const updateData = {};
    let cachedUser = null;

    const ensureUser = async () => {
      if (cachedUser) {
        return cachedUser;
      }
      cachedUser = await User.findById(userId);
      return cachedUser;
    };

    if (req.body.name !== undefined) updateData.name = req.body.name;
    if (req.body.gender !== undefined) updateData.gender = req.body.gender;
    if (req.body.dob !== undefined) updateData.dob = new Date(req.body.dob);
    if (req.body.email !== undefined) updateData.email = req.body.email.toLowerCase().trim();

    if (req.body.interestedIn !== undefined) updateData.interestedIn = req.body.interestedIn;
    if (req.body.lookingFor !== undefined) updateData.lookingFor = req.body.lookingFor;
    if (req.body.distancePreference !== undefined) updateData.distancePreference = req.body.distancePreference;
    if (req.body.ageRange !== undefined) updateData.ageRange = req.body.ageRange;

    if (req.body.currentRelationship !== undefined) updateData.currentRelationship = req.body.currentRelationship;
    if (req.body.height !== undefined) updateData.height = req.body.height;
    if (req.body.job !== undefined) updateData.job = req.body.job;
    if (req.body.education !== undefined) updateData.education = req.body.education;
    if (req.body.hobby !== undefined) updateData.hobby = req.body.hobby;
    if (req.body.about !== undefined) updateData.about = req.body.about;

    if (req.body.address !== undefined) {
      const user = await ensureUser();
      if (!user) {
        return res.status(404).json({
          status: false,
          message: "User not found",
        });
      }

      const currentAddress = user.address
        ? (typeof user.address.toObject === "function"
          ? user.address.toObject()
          : { ...user.address })
        : {};

      updateData.address = {
        ...currentAddress,
        ...req.body.address,
      };
    }

    if (req.file) {
      if (!isCloudinaryConfigured()) {
        return res.status(500).json({
          status: false,
          message: "File upload service is not configured",
        });
      }

      const user = await ensureUser();
      if (!user) {
        return res.status(404).json({
          status: false,
          message: "User not found",
        });
      }

      if (user.profileImage) {
        const publicId = extractPublicId(user.profileImage);
        if (publicId) {
          const deleteResult = await deleteFromCloudinary(publicId);
          if (!deleteResult.success) {
            console.warn("Failed to delete existing profile image:", deleteResult.error);
          }
        }
      }

      const uploadResult = await uploadToCloudinary(req.file.buffer, {
        folder: 'dating-app/profiles'
      });

      if (!uploadResult.success) {
        return res.status(500).json({
          status: false,
          message: "Failed to upload image",
          error: uploadResult.error,
        });
      }

      updateData.profileImage = uploadResult.url;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        status: false,
        message: "No fields to update",
      });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    const age = user.dob 
      ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) 
      : null;

    const city = user.address?.city || "";

    return res.status(200).json({
      status: true,
      message: "Profile updated successfully",
      data: [
        {
          _id: user._id,
          name: user.name,
          age: age,
          job: user.job || "",
          city: city,
          distance: city ? city : "Nearby",
          mobile: user.mobile,
          email: user.email,
          gender: user.gender,
          dob: user.dob,
          interestedIn: user.interestedIn || [],
          lookingFor: user.lookingFor || [],
          distancePreference: user.distancePreference,
          currentRelationship: user.currentRelationship,
          height: user.height,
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
          isProfileComplete: !!(user.name && user.gender && user.dob && user.interestedIn && user.interestedIn.length > 0),
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        }
      ]
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to update profile",
      error: error.message,
    });
  }
};

export const addProfileImages = async (req, res) => {
  try {
    const userId = req.userId;

    if (!isCloudinaryConfigured()) {
      return res.status(500).json({
        status: false,
        message: "File upload service is not configured",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        status: false,
        message: "Please upload an image file",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    if (user.profileImage) {
      const publicId = extractPublicId(user.profileImage);
      if (publicId) {
        await deleteFromCloudinary(publicId);
      }
    }

    const uploadResult = await uploadToCloudinary(req.file.buffer, {
      folder: 'dating-app/profiles'
    });

    if (!uploadResult.success) {
      return res.status(500).json({
        status: false,
        message: "Failed to upload image",
        error: uploadResult.error,
      });
    }

    user.profileImage = uploadResult.url;

    await user.save();

    return res.status(200).json({
      status: true,
      message: "Profile image uploaded successfully",
      data: {
        profileImage: user.profileImage,
      },
    });
  } catch (error) {
    console.error("Error uploading profile image:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to upload profile image",
      error: error.message,
    });
  }
};

export const addPictures = async (req, res) => {
  try {
    const userId = req.userId;
    const maxPictures = 50;

    if (!isCloudinaryConfigured()) {
      return res.status(500).json({
        status: false,
        message: "File upload service is not configured",
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        status: false,
        message: "Please upload at least one image file",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    const currentPictureCount = user.pictures ? user.pictures.length : 0;
    if (currentPictureCount + req.files.length > maxPictures) {
      return res.status(400).json({
        status: false,
        message: `Cannot upload more than ${maxPictures} pictures. You currently have ${currentPictureCount} pictures.`,
      });
    }

    const fileBuffers = req.files.map(file => file.buffer);

    const uploadResult = await uploadMultipleToCloudinary(fileBuffers, {
      folder: 'dating-app/pictures'
    });

    if (!uploadResult.success) {
      return res.status(500).json({
        status: false,
        message: "Failed to upload pictures",
        error: uploadResult.error,
      });
    }

    if (!user.pictures) {
      user.pictures = [];
    }
    user.pictures.push(...uploadResult.urls);

    await user.save();

    return res.status(200).json({
      status: true,
      message: `${req.files.length} picture(s) uploaded successfully`,
      data: {
        pictures: user.pictures,
        uploadedCount: req.files.length,
        totalCount: user.pictures.length,
      },
    });
  } catch (error) {
    console.error("Error uploading pictures:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to upload pictures",
      error: error.message,
    });
  }
};

export const removeProfileImage = async (req, res) => {
  try {
    const userId = req.userId;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    if (!user.profileImage) {
      return res.status(404).json({
        status: false,
        message: "No profile image found",
      });
    }

    if (isCloudinaryConfigured()) {
      const publicId = extractPublicId(user.profileImage);
      if (publicId) {
        const deleteResult = await deleteFromCloudinary(publicId);
        if (!deleteResult.success) {
          console.warn("Failed to delete profile image from Cloudinary:", deleteResult.error);
        }
      }
    }

    user.profileImage = null;
    await user.save();

    return res.status(200).json({
      status: true,
      message: "Profile image removed successfully",
      data: {
        profileImage: user.profileImage,
      },
    });
  } catch (error) {
    console.error("Error removing profile image:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to remove profile image",
      error: error.message,
    });
  }
};

export const removePicture = async (req, res) => {
  try {
    const userId = req.userId;
    const { index, imageUrl } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    if (!user.pictures || user.pictures.length === 0) {
      return res.status(404).json({
        status: false,
        message: "No pictures found",
      });
    }

    let pictureToRemove;
    let removeIndex;

    if (index !== undefined && index >= 0 && index < user.pictures.length) {
      pictureToRemove = user.pictures[index];
      removeIndex = index;
    } else if (imageUrl) {
      removeIndex = user.pictures.indexOf(imageUrl);
      if (removeIndex === -1) {
        return res.status(404).json({
          status: false,
          message: "Picture URL not found in pictures",
        });
      }
      pictureToRemove = imageUrl;
    } else {
      return res.status(400).json({
        status: false,
        message: "Please provide either 'index' (number) or 'imageUrl' (string) to remove",
      });
    }

    if (isCloudinaryConfigured()) {
      const publicId = extractPublicId(pictureToRemove);
      if (publicId) {
        const deleteResult = await deleteFromCloudinary(publicId);
        if (!deleteResult.success) {
          console.warn("Failed to delete picture from Cloudinary:", deleteResult.error);
        }
      }
    }

    user.pictures.splice(removeIndex, 1);
    await user.save();

    return res.status(200).json({
      status: true,
      message: "Picture removed successfully",
      data: {
        pictures: user.pictures,
        removedPicture: pictureToRemove,
        remainingCount: user.pictures.length,
      },
    });
  } catch (error) {
    console.error("Error removing picture:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to remove picture",
      error: error.message,
    });
  }
};
export const getPublicProfile = async (req, res) => {
  try {
    const viewerId = req.userId;
    const targetId = req.params.id;

    if (!targetId) {
      return res.status(400).json({ status: false, message: "Missing user id" });
    }

    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({ status: false, message: "Invalid user id" });
    }

    const user = await User.findById(targetId).select("-password -email -mobile");

    if (!user) {
      return res.status(404).json({ status: false, message: "User not found" });
    }

    // hide profiles that are deactivated or permanently banned
    if (user.isDeactivated || user.banType === 'permanent' || (user.status && user.status.toLowerCase() !== 'active')) {
      return res.status(404).json({ status: false, message: "Profile not available" });
    }

    // if the target user blocked the viewer, do not allow viewing
    const blockedByTarget = await Block.findOne({ blocker: targetId, blocked: viewerId });
    if (blockedByTarget) {
      return res.status(403).json({ status: false, message: "You are blocked by this user" });
    }

    // flags about interactions between viewer and target
    const [viewerBlockedTarget, likeDocToTarget, likeDocToViewer, matchDoc] = await Promise.all([
      Block.findOne({ blocker: viewerId, blocked: targetId }),
      Like.findOne({ likedTo: targetId, likedBy: viewerId }),
      Like.findOne({ likedTo: viewerId, likedBy: targetId }),
      Match.findOne({ users: { $all: [viewerId, targetId] } }),
    ]);

    const age = user.dob
      ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : null;

    const city = user.address?.city || "";

    return res.status(200).json({
      status: true,
      message: "Public profile fetched successfully",
      data: {
        _id: user._id,
        name: user.name,
        age: age,
        job: user.job || "",
        city: city,
        distance: city ? city : "Nearby",
        gender: user.gender,
        interestedIn: user.interestedIn || [],
        lookingFor: user.lookingFor || [],
        education: user.education || "",
        hobby: user.hobby || [],
        about: user.about || "",
        profileImage: user.profileImage,
        pictures: user.pictures || [],
        isProfileComplete: !!(user.name && user.gender && user.dob && user.interestedIn && user.interestedIn.length > 0),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        flags: {
          viewerBlockedTarget: !!viewerBlockedTarget,
          hasLiked: !!likeDocToTarget,
          isLikedBy: !!likeDocToViewer,
          isMatched: !!matchDoc,
        }
      }
    });
  } catch (error) {
    console.error("Error fetching public profile:", error);
    return res.status(500).json({ status: false, message: "Failed to fetch public profile", error: error.message });
  }
};
export const getProfile = async (req, res) => {
  try {
    const userId = req.userId;

    const user = await User.findById(userId).select("-password");

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    const age = user.dob 
      ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) 
      : null;

    const city = user.address?.city || "";

    return res.status(200).json({
      status: true,
      message: "Profile fetched successfully",
      data: [
        {
          _id: user._id,
          name: user.name,
          age: age,
          job: user.job || "",
          city: city,
          distance: city ? city : "Nearby",
          mobile: user.mobile,
          email: user.email,
          gender: user.gender,
          dob: user.dob,
          interestedIn: user.interestedIn || [],
          lookingFor: user.lookingFor || [],
          distancePreference: user.distancePreference,
          currentRelationship: user.currentRelationship,
          height: user.height,
          education: user.education,
          hobby: user.hobby || [],
          about: user.about || "",
          ageRange: user.ageRange,
          address: user.address || {},
          profileImage: user.profileImage,
          pictures: user.pictures || [],
          remainingLikes: user.remainingLikes,
          remainingSuperLikes: user.remainingSuperLikes,
          plan: user.plan,
          status: user.status,
          isProfileComplete: !!(user.name && user.gender && user.dob && user.interestedIn && user.interestedIn.length > 0),
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        }
      ]
    });
  } catch (error) {
    console.error("Error fetching profile:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch profile",
      error: error.message,
    });
  }
};

export const getMe = async (req, res) => {
  try {
    const userId = req.userId;

    const user = await User.findById(userId).select("-password");

    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    const age = user.dob 
      ? Math.floor((Date.now() - new Date(user.dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)) 
      : null;

    const city = user.address?.city || "";

    return res.status(200).json({
      status: true,
      message: "User info fetched successfully",
      data: [
        {
          _id: user._id,
          name: user.name,
          age: age,
          job: user.job || "",
          city: city,
          distance: city ? city : "Nearby",
          mobile: user.mobile,
          email: user.email,
          gender: user.gender,
          profileImage: user.profileImage,
          pictures: user.pictures || [],
          isProfileComplete: !!(user.name && user.gender && user.dob && user.interestedIn && user.interestedIn.length > 0),
        }
      ]
    });
  } catch (error) {
    console.error("Error fetching user info:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch user info",
      error: error.message,
    });
  }
};
