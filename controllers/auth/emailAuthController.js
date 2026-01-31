/**
 * Email OTP authentication:
 * 1. Send OTP – body: { email } → returns verifyToken (no email in verify step)
 * 2. Verify OTP – body: { otp, verifyToken } (email nahi, token se resolve)
 */

import User from "../../models/user.js";
import OTP from "../../models/otp.js";
import jwt from "jsonwebtoken";
import { generateOTP } from "../../utility/twilioService.js";
import { sendOTPEmail } from "../../utility/emailService.js";
import { getFreePlanUsageLimits } from "../../utility/planService.js";

const JWT_SECRET = process.env.JWT_SECRET;
const VERIFY_TOKEN_EXPIRY = "10m"; // verify step ke liye 10 min
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const generateToken = (userId, identifier) => {
  return jwt.sign(
    { userId, email: identifier },
    JWT_SECRET,
    { expiresIn: "30d" }
  );
};

const generateVerifyToken = (email) => {
  return jwt.sign(
    { email, purpose: "email-otp-verify" },
    JWT_SECRET,
    { expiresIn: VERIFY_TOKEN_EXPIRY }
  );
};

const buildUserResponse = (user) => {
  const isProfileComplete = !!(
    user.name &&
    user.gender &&
    user.dob &&
    user.interestedIn &&
    user.interestedIn.length > 0
  );
  const age = user.dob
    ? Math.floor(
        (Date.now() - new Date(user.dob).getTime()) /
          (365.25 * 24 * 60 * 60 * 1000)
      )
    : null;
  const city = user.address?.city || "";

  return {
    _id: user._id,
    name: user.name,
    gender: user.gender,
    dob: user.dob,
    age,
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
    distance: city || "Nearby",
    profileComplete: isProfileComplete,
  };
};

/**
 * POST /api/auth/user/email
 * - Send OTP: body { email } → returns { verifyToken, nextStep: "verify-otp" }
 * - Verify OTP: body { otp, verifyToken } (body mein email nahi)
 */
export const emailAuth = async (req, res) => {
  try {
    if (!JWT_SECRET) {
      return res.status(500).json({
        status: false,
        message: "Server configuration error",
      });
    }

    const { email: bodyEmail, otp, verifyToken } = req.body;

    // —— Verify OTP: body { otp, verifyToken } (email nahi) ——
    if (otp != null && otp !== "" && verifyToken) {
      let email;
      try {
        const decoded = jwt.verify(verifyToken, JWT_SECRET);
        if (decoded.purpose !== "email-otp-verify" || !decoded.email) {
          return res.status(400).json({
            status: false,
            message: "Invalid or expired verification. Please request a new OTP.",
          });
        }
        email = decoded.email;
      } catch (err) {
        return res.status(400).json({
          status: false,
          message: "Invalid or expired verification. Please request a new OTP.",
        });
      }

      const otpRecord = await OTP.findOne({
        email,
        otp: String(otp).trim(),
        verified: false,
        expiresAt: { $gt: new Date() },
      });

      if (!otpRecord) {
        return res.status(400).json({
          status: false,
          message: "Invalid or expired OTP",
        });
      }

      let user = await User.findOne({ email });

      otpRecord.verified = true;
      await otpRecord.save();

      if (!user) {
        const freeLimits = await getFreePlanUsageLimits();
        user = await User.create({
          email,
          status: "Incomplete",
          plan: "free",
          remainingLikes: freeLimits.dailyLikes,
          remainingSuperLikes: freeLimits.dailySuperLikes,
        });

        const token = generateToken(user._id, user.email);

        return res.status(200).json({
          status: true,
          message: "OTP verified. Please complete your profile to continue.",
          data: {
            ...buildUserResponse(user),
            userId: user._id,
            email: user.email,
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

      const token = generateToken(user._id, user.email);

      return res.status(200).json({
        status: true,
        message: "Logged in successfully. Welcome back!",
        data: {
          ...buildUserResponse(user),
          token,
          isNewUser: false,
          nextStep: "home-feed",
        },
      });
    }

    // —— Send OTP: body { email } ——
    if (!bodyEmail || typeof bodyEmail !== "string") {
      return res.status(400).json({
        status: false,
        message: "Email is required",
      });
    }

    const email = bodyEmail.trim().toLowerCase();

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        status: false,
        message: "Invalid email address",
      });
    }

    const existingUser = await User.findOne({ email });
    const otpCode = generateOTP();

    await OTP.deleteMany({ email });

    await OTP.create({
      email,
      otp: otpCode,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    const sendResult = await sendOTPEmail(email, otpCode);

    if (!sendResult.success) {
      return res.status(500).json({
        status: false,
        message: "Failed to send OTP to email. Please try again.",
        error: sendResult.error,
      });
    }

    const tokenForVerify = generateVerifyToken(email);

    return res.status(200).json({
      status: true,
      message: existingUser
        ? "OTP sent to your email. Please verify to login."
        : "OTP sent to your email. Verify to create your account.",
      data: {
        verifyToken: tokenForVerify,
        expiresIn: "5 minutes",
        isNewUser: !existingUser,
        nextStep: "verify-otp",
      },
    });
  } catch (error) {
    console.error("Email auth error:", error);
    return res.status(500).json({
      status: false,
      message: "Authentication failed",
      error: error.message,
    });
  }
};
