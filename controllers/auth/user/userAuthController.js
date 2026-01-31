import jwt from "jsonwebtoken";
import TokenBlacklist from "../../../models/tokenBlacklist.js";

const secretKey = process.env.JWT_SECRET;

if (!secretKey) {
  throw new Error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
}

export const UserLogout = async (req, res) => {
  try {
    const token = req.token; // Get token from middleware
    const userId = req.userId;

    if (!token) {
      return res.status(400).json({
        status: false,
        message: "No token found"
      });
    }

    // Decode token to get expiry
    const decoded = jwt.decode(token);
    const expiresAt = new Date(decoded.exp * 1000); // Convert to milliseconds

    // Add token to blacklist
    await TokenBlacklist.create({
      token,
      userId,
      expiresAt,
    });

    // Clear cookie
    res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    return res.status(200).json({
      status: true,
      message: "Logout successful. Token has been invalidated."
    });
  } catch (error) {
    console.error("User logout error:", error);
    return res.status(500).json({ 
      status: false, 
      message: "Internal server error",
      error: error.message 
    });
  }
};
