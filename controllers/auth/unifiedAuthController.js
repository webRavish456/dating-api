import User from "../../models/user.js";
import OTP from "../../models/otp.js";
import jwt from "jsonwebtoken";
import { sendOTP, generateOTP } from "../../utility/twilioService.js";
import { getFreePlanUsageLimits } from "../../utility/planService.js";

export const unifiedAuth = async (req, res) => {
  try {
    let { number, otp } = req.body;

    if (!number) {
      return res.status(400).json({
        status: false,
        message: "Mobile number is required",
      });
    }

    number = number.toString().replace(/\s+/g, '');
    
    if (!/^\d{10}$/.test(number)) {
      return res.status(400).json({
        status: false,
        message: "Invalid mobile number. Please enter 10 digit number.",
      });
    }

    const mobile = `+91${number}`;

    if (!otp) {
      const existingUser = await User.findOne({ mobile });

      const otpCode = generateOTP();
      
      await OTP.deleteMany({ mobile });
      
      await OTP.create({
        mobile,
        otp: otpCode,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      });

      const twilioResult = await sendOTP(mobile, otpCode);

      if (!twilioResult.success) {
        return res.status(500).json({
          status: false,
          message: "Failed to send OTP. Please try again.",
          error: twilioResult.error,
        });
      }

      if (!existingUser) {
        return res.status(200).json({
          status: true,
          message: "User is not registered. Sending OTP for creating account.",
          data: {
            mobile,
            otp: otpCode,
            expiresIn: "5 minutes",
            isNewUser: true,
            nextStep: "verify-otp",
          },
        });
      }

      return res.status(200).json({
        status: true,
        message: "OTP sent successfully. Please verify to login.",
        data: {
          mobile,
          otp: otpCode,
          expiresIn: "5 minutes",
          isNewUser: false,
          nextStep: "verify-otp",
        },
      });
    }

    const otpRecord = await OTP.findOne({
      mobile,
      otp,
      verified: false,
      expiresAt: { $gt: new Date() },
    });

    if (!otpRecord) {
      return res.status(400).json({
        status: false,
        message: "Invalid or expired OTP",
      });
    }

    let user = await User.findOne({ mobile });

    // Mark OTP as verified
    otpRecord.verified = true;
    await otpRecord.save();

    // Generate token
    const generateToken = (userId, userMobile) => {
      return jwt.sign(
        { userId, mobile: userMobile },
        process.env.JWT_SECRET,
        { expiresIn: "30d" }
      );
    };

    if (!user) {
      const freeLimits = await getFreePlanUsageLimits();
      user = await User.create({
        mobile,
        status: "Incomplete",
        plan: "free",
        remainingLikes: freeLimits.dailyLikes,
        remainingSuperLikes: freeLimits.dailySuperLikes,
      });

      const token = generateToken(user._id, user.mobile);

      return res.status(200).json({
        status: true,
        message: "OTP verified successfully. Please complete your profile to continue.",
        data: {
          userId: user._id,
          mobile: user.mobile,
          token,
          isNewUser: true,
          profileComplete: false,
          nextStep: "update-profile",
        },
      });
    }

    if (user.status !== "Active" && user.status !== "Incomplete") {
      return res.status(403).json({
        status: false,
        message: "Your account is not active. Please contact support.",
      });
    }

    const token = generateToken(user._id, user.mobile);

    const isProfileComplete = !!(
      user.name && 
      user.gender && 
      user.dob && 
      user.interestedIn && 
      user.interestedIn.length > 0
    );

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
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      distance: city ? city : "Nearby",
      profileComplete: isProfileComplete,
    };

    return res.status(200).json({
      status: true,
      message: "Logged in successfully. Welcome back!",
      data: {
        ...userData,
        token,
        isNewUser: false,
        nextStep: "home-feed",
      },
    });

  } catch (error) {
    console.error("Unified Auth Error:", error);
    return res.status(500).json({
      status: false,
      message: "Authentication failed",
      error: error.message,
    });
  }
};
