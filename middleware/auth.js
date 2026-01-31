import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import TokenBlacklist from '../models/tokenBlacklist.js';

dotenv.config();

const secretKey = process.env.JWT_SECRET;

if (!secretKey) {
  throw new Error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
}

const verifyToken = async (req, res, next) => {
  
  // First check if token was extracted before multer processed the request
  let token = req.extractedToken;
  
  // If not extracted, check for token in Authorization header (case insensitive)
  if (!token) {
    token = req.headers['authorization']?.split(' ')[1];
  }
  
  // Also check for full Authorization header (sometimes sent as-is)
  if (!token && req.headers['authorization']?.startsWith('Bearer ')) {
    token = req.headers['authorization'].replace('Bearer ', '');
  }
  
  // Check for lowercase authorization header
  if (!token) {
    token = req.headers['Authorization']?.split(' ')[1];
  }
  
  if (!token && req.headers['Authorization']?.startsWith('Bearer ')) {
    token = req.headers['Authorization'].replace('Bearer ', '');
  }
  
  // Check cookies as fallback
  if (!token) {
    token = req.cookies?.token;
  }

  if (!token) {
    return res.status(401).json({ 
      status: false,
      message: 'Access denied. No token provided.' 
    });
  }

  try {
    // Check if token is blacklisted (logged out)
    const blacklisted = await TokenBlacklist.findOne({ token });
    if (blacklisted) {
      return res.status(401).json({ 
        status: false,
        message: 'Token has been invalidated. Please login again.' 
      });
    }

    const decoded = jwt.verify(token, secretKey);
    req.user = decoded;
    req.user.id = decoded.userId;
    req.userId = decoded.userId; // Add this for consistency
    req.token = token; // Store token for logout
    next();
  } 
  catch (error) {
    return res.status(401).json({ 
      status: false,
      message: 'Invalid token or expired token' 
    });
  }
};


export default verifyToken;