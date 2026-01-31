import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import Staff from '../models/staff.js';

dotenv.config();

const secretKey = process.env.JWT_SECRET;

if (!secretKey) {
  throw new Error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
}

export const requirePermission = (module, action) => {
  return async (req, res, next) => {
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

      if (decoded.type !== 'staff') {
        return res.status(403).json({
          status: false,
          message: 'Access denied. Staff credentials required.'
        });
      }

      const staff = await Staff.findById(decoded.userId);
      if (!staff) {
        return res.status(401).json({
          status: false,
          message: 'Staff member not found.'
        });
      }

      if (staff.status !== 'active') {
        return res.status(403).json({
          status: false,
          message: 'Account is inactive.'
        });
      }

      if (!staff.hasPermission(module, action)) {
        return res.status(403).json({
          status: false,
          message: `Access denied. Required permission: ${module}.${action}`
        });
      }

      req.staff = staff;
      next();
    } catch (error) {
      return res.status(401).json({
        status: false,
        message: 'Invalid token or expired token'
      });
    }
  };
};


export const authorize = (...allowedRoles) => {
  return async (req, res, next) => {
    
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
      
      // check if user is not staff
      if (decoded.type !== 'staff') {
        return res.status(403).json({
          status: false,
          message: 'Access denied. Staff credentials required.'
        });
      }

      const staff = await Staff.findById(decoded.userId);
      if (!staff) {
        return res.status(401).json({
          status: false,
          message: 'Staff member not found.'
        });
      }

      if (staff.status !== 'active') {
        return res.status(403).json({
          status: false,
          message: 'Account is inactive.'
        });
      }

      if (!allowedRoles.includes(decoded.role)) {
        return res.status(403).json({
          status: false,
          message: `Access denied. Required role: ${allowedRoles.join(' or ')}. Your role: ${decoded.role}`
        });
      }

      req.staff = staff;
      next();
    } catch (error) {
      return res.status(401).json({
        status: false,
        message: 'Invalid token or expired token'
      });
    }
  };
};


/**
 * pre-defined role middleware with hierarchical access:
 */

// Level 1: SUPER_ADMIN ONLY - highest authority
export const superAdminOnly = authorize('super_admin');

// Level 2: ADMIN ONLY - high authority
export const adminOnly = authorize('admin', 'super_admin');

// Level 3: MODERATOR AND ABOVE - includes admin, super_admin, moderator
export const moderatorAndAbove = authorize('admin', 'super_admin', 'moderator');

// Level 4: CMS_ADMIN AND ABOVE - includes all roles
export const cmsAdminAndAbove = authorize('admin', 'super_admin', 'moderator', 'cms_admin');

// Level 5: ALL STAFF - includes all staff roles
export const staffOnly = authorize('admin', 'super_admin', 'moderator', 'cms_admin');

/**
 * permission-based middleware shortcuts
 */

// user management permissions
export const canViewUsers = requirePermission('users', 'view');
export const canEditUsers = requirePermission('users', 'edit');
export const canDeleteUsers = requirePermission('users', 'delete');
export const canBanUsers = requirePermission('users', 'ban');

// report management permissions
export const canViewReports = requirePermission('reports', 'view');
export const canModerateReports = requirePermission('reports', 'moderate');

// match & chat permissions
export const canViewMatches = requirePermission('matches', 'view');
export const canModerateMatches = requirePermission('matches', 'moderate');

// CMS permissions
export const canViewCMS = requirePermission('cms', 'view');
export const canEditCMS = requirePermission('cms', 'edit');
export const canPublishCMS = requirePermission('cms', 'publish');

// plan management permissions
export const canViewPlans = requirePermission('plans', 'view');
export const canEditPlans = requirePermission('plans', 'edit');

// payment permissions
export const canViewPayments = requirePermission('payments', 'view');
export const canConfigurePayments = requirePermission('payments', 'configure');

// analytics permissions
export const canViewAnalytics = requirePermission('analytics', 'view');

// support permissions
export const canViewSupport = requirePermission('support', 'view');
export const canRespondSupport = requirePermission('support', 'respond');

// staff management permissions
export const canViewStaff = requirePermission('staff', 'view');
export const canManageStaff = requirePermission('staff', 'manage');
