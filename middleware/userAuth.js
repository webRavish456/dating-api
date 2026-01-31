import jwt from 'jsonwebtoken';

const secretKey = process.env.JWT_SECRET || "your-secret-key";

/**
 * Middleware to verify if the token belongs to a regular user (not staff)
 */
export const verifyUser = (req, res, next) => {
  // Check for token in Authorization header first, then in cookies
  let token = req.headers['authorization']?.split(' ')[1];
  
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
    const decoded = jwt.verify(token, secretKey);
    req.user = decoded;

    // Check if token is for regular user (not staff)
    if (decoded.type === 'staff') {
      return res.status(403).json({ 
        status: false,
        message: 'Access denied. This endpoint is for users only.' 
      });
    }

    next();
  } catch (error) {
    return res.status(401).json({ 
      status: false,
      message: 'Invalid token or expired token' 
    });
  }
};

/**
 * Middleware to verify token without type restriction (for chat, etc.)
 */
export const verifyAnyToken = (req, res, next) => {
  // Check for token in Authorization header first, then in cookies
  let token = req.headers['authorization']?.split(' ')[1];
  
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
    const decoded = jwt.verify(token, secretKey);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ 
      status: false,
      message: 'Invalid token or expired token' 
    });
  }
};
