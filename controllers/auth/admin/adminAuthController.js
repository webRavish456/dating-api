import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Staff from '../../../models/staff.js';
import dotenv from 'dotenv';

dotenv.config();

const secretKey = process.env.JWT_SECRET;

if (!secretKey) {
  throw new Error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
}

// Staff Login (Admin/Manager)
export const staffLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: false,
        message: "Email and password are required"
      });
    }

    // Find staff member
    const staff = await Staff.findOne({ email });

    if (!staff) {
      return res.status(401).json({
        status: false,
        message: "Invalid credentials"
      });
    }

    // Check if staff is active
    if (staff.status !== 'active') {
      return res.status(403).json({
        status: false,
        message: "Account is inactive. Contact administrator."
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, staff.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        status: false,
        message: "Invalid credentials"
      });
    }

    // Log login activity
    const ipAddress = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
    const userAgent = req.get('User-Agent') || 'Unknown';
    staff.logLogin(ipAddress, userAgent);
    await staff.save();

    // Create JWT token
    const access_token = jwt.sign(
      {
        userId: staff._id,
        email: staff.email,
        role: staff.role,
        type: 'staff' // Important: distinguish staff from users
      },
      secretKey,
      { expiresIn: "28d" }
    );

    const expiresIn = 28 * 24 * 60 * 60 * 1000;
    const expiryDate = new Date(Date.now() + expiresIn).toISOString();

    // Set JWT token as HTTP-only cookie
    res.cookie('token', access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      // allow cross-site cookies in development (frontend on localhost:3000)
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: expiresIn
    });

    return res.status(200).json({
      status: true,
      message: "Login successful!",
      access_token,
      expiresAt: expiryDate,
      staff: {
        id: staff._id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        permissions: staff.permissions
      }
    });

  } catch (error) {
    console.error("Staff login error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error"
    });
  }
};

// Staff Logout
export const staffLogout = async (req, res) => {
  try {
    // Log logout activity if staff is authenticated
    if (req.user && req.user.type === 'staff') {
      const staff = await Staff.findById(req.user.userId);
      if (staff) {
        staff.logLogout();
        await staff.save();
      }
    }

    res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    return res.status(200).json({
      status: true,
      message: "Logout successful"
    });
  } catch (error) {
    console.error("Staff logout error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error"
    });
  }
};

// Create Staff Member (Super Admin only)
export const createStaff = async (req, res) => {
  try {
    const { name, email, mobile, password, role, department } = req.body;

    if (!name || !email || !mobile || !password || !role) {
      return res.status(400).json({
        status: false,
        message: "All fields are required"
      });
    }

    // Validate role
    const validRoles = ['super_admin', 'admin', 'moderator', 'cms_admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        status: false,
        message: "Invalid role. Must be one of: super_admin, admin, moderator, cms_admin"
      });
    }

    // Check if staff already exists
    const existingStaff = await Staff.findOne({
      $or: [{ email }, { mobile }]
    });

    if (existingStaff) {
      return res.status(409).json({
        status: false,
        message: "Staff member with this email or mobile already exists"
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create staff
    const newStaff = await Staff.create({
      name,
      email,
      mobile,
      password: hashedPassword,
      role,
      department: department || 'Operations',
      createdBy: req.user?.userId || null // Track who created this staff member (nullable when called without auth)
    });

    return res.status(201).json({
      status: true,
      message: "Staff member created successfully",
      staff: {
        id: newStaff._id,
        name: newStaff.name,
        email: newStaff.email,
        role: newStaff.role,
        permissions: newStaff.permissions
      }
    });

  } catch (error) {
    console.error("Create staff error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error"
    });
  }
};
