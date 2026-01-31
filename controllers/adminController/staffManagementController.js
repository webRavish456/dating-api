import StaffModel from "../../models/staff.js";

export const getAllStaff = async (req, res) => {
  try {
    const { page = 1, limit = 20, role, status, search } = req.query;

    let query = {};

    if (role) query.role = role;
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    const staff = await StaffModel.find(query)
      .select("-password")
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await StaffModel.countDocuments(query);

    res.status(200).json({
      status: true,
      message: "Staff members retrieved successfully",
      data: staff,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        totalStaff: total,
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching staff members",
      error: error.message
    });
  }
};

export const getStaffDetails = async (req, res) => {
  try {
    const { staffId } = req.params;

    const staff = await StaffModel.findById(staffId)
      .select("-password")
      .populate('createdBy', 'name email');

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff member not found"
      });
    }

    res.status(200).json({
      status: true,
      message: "Staff details retrieved successfully",
      data: staff
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching staff details",
      error: error.message
    });
  }
};

export const createStaff = async (req, res) => {
  try {
    const { name, email, mobile, password, role, department, permissions } = req.body;

    if (!name || !email || !mobile || !password || !role) {
      return res.status(400).json({
        status: false,
        message: "Name, email, mobile, password, and role are required"
      });
    }

    const validRoles = ['super_admin', 'admin', 'moderator', 'cms_admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        status: false,
        message: "Invalid role. Must be one of: super_admin, admin, moderator, cms_admin"
      });
    }

    const existingStaff = await StaffModel.findOne({
      $or: [{ email }, { mobile }]
    });

    if (existingStaff) {
      return res.status(409).json({
        status: false,
        message: "Staff member with this email or mobile already exists"
      });
    }

    const staffData = {
      name,
      email,
      mobile,
      password,
      role,
      department: department || 'Operations',
      createdBy: req.user?.userId || null
    };

    if (permissions) {
      staffData.permissions = permissions;
    }

    const newStaff = new StaffModel(staffData);
    await newStaff.save();

    res.status(201).json({
      status: true,
      message: "Staff member created successfully",
      data: {
        id: newStaff._id,
        name: newStaff.name,
        email: newStaff.email,
        role: newStaff.role,
        permissions: newStaff.permissions,
        status: newStaff.status
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error creating staff member",
      error: error.message
    });
  }
};

export const updateStaff = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { name, email, mobile, department, role, permissions } = req.body;

    const staff = await StaffModel.findById(staffId);

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff member not found"
      });
    }

    if (role && role !== staff.role) {
      if (role === 'super_admin' && req.user.role !== 'super_admin') {
        return res.status(403).json({
          status: false,
          message: "Only super admins can assign super admin role"
        });
      }
    }

    if (name) staff.name = name;
    if (email) staff.email = email;
    if (mobile) staff.mobile = mobile;
    if (department) staff.department = department;
    if (role) staff.role = role;
    if (permissions) staff.permissions = permissions;

    await staff.save();

    res.status(200).json({
      status: true,
      message: "Staff updated successfully",
      data: {
        id: staff._id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        permissions: staff.permissions,
        status: staff.status
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error updating staff",
      error: error.message
    });
  }
};

export const deleteStaff = async (req, res) => {
  try {
    const { staffId } = req.params;

    if (staffId === req.user?.userId) {
      return res.status(403).json({
        status: false,
        message: "Cannot delete your own account"
      });
    }

    const staff = await StaffModel.findByIdAndDelete(staffId);

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff member not found"
      });
    }

    res.status(200).json({
      status: true,
      message: `Staff member ${staff.name} deleted successfully`
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error deleting staff",
      error: error.message
    });
  }
};

export const updateStaffStatus = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { status } = req.body;

    if (!status || !['active', 'inactive'].includes(status)) {
      return res.status(400).json({
        status: false,
        message: "Valid status required (active or inactive)"
      });
    }

    const staff = await StaffModel.findById(staffId);

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff member not found"
      });
    }

    if (status === 'inactive' && staff.role === 'super_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({
        status: false,
        message: "Only super admins can deactivate other super admins"
      });
    }

    staff.status = status;
    await staff.save();

    res.status(200).json({
      status: true,
      message: `Staff status updated to ${status}`,
      data: {
        id: staff._id,
        name: staff.name,
        status: staff.status
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error updating staff status",
      error: error.message
    });
  }
};

export const updateStaffPermissions = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { permissions } = req.body;

    if (!permissions) {
      return res.status(400).json({
        status: false,
        message: "Permissions object is required"
      });
    }

    const staff = await StaffModel.findById(staffId);

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff member not found"
      });
    }

    if (staff.role === 'super_admin') {
      return res.status(403).json({
        status: false,
        message: "Cannot modify super admin permissions"
      });
    }

    staff.permissions = permissions;
    await staff.save();

    res.status(200).json({
      status: true,
      message: "Staff permissions updated successfully",
      data: {
        id: staff._id,
        name: staff.name,
        role: staff.role,
        permissions: staff.permissions
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error updating staff permissions",
      error: error.message
    });
  }
};

export const getStaffLoginHistory = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const staff = await StaffModel.findById(staffId)
      .select('name email loginHistory lastLogin')
      .populate('createdBy', 'name');

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff member not found"
      });
    }

    const sortedHistory = staff.loginHistory
      .sort((a, b) => new Date(b.loginTime) - new Date(a.loginTime))
      .slice((page - 1) * limit, page * limit);

    res.status(200).json({
      status: true,
      message: "Login history retrieved successfully",
      data: {
        staff: {
          id: staff._id,
          name: staff.name,
          email: staff.email
        },
        lastLogin: staff.lastLogin,
        loginHistory: sortedHistory,
        pagination: {
          currentPage: parseInt(page),
          totalRecords: staff.loginHistory.length,
          hasNext: page * limit < staff.loginHistory.length,
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching login history",
      error: error.message
    });
  }
};

export const getStaffStats = async (req, res) => {
  try {
    const totalStaff = await StaffModel.countDocuments();
    const activeStaff = await StaffModel.countDocuments({ status: 'active' });
    const inactiveStaff = await StaffModel.countDocuments({ status: 'inactive' });

    const roleStats = await StaffModel.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } }
    ]);

    const roleBreakdown = {};
    roleStats.forEach(stat => {
      roleBreakdown[stat._id] = stat.count;
    });

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentLogins = await StaffModel.countDocuments({
      'lastLogin.timestamp': { $gte: sevenDaysAgo }
    });

    res.status(200).json({
      status: true,
      message: "Staff statistics retrieved successfully",
      data: {
        total: totalStaff,
        active: activeStaff,
        inactive: inactiveStaff,
        roles: roleBreakdown,
        recentActivity: {
          loggedInLast7Days: recentLogins
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching staff statistics",
      error: error.message
    });
  }
};

export const getMyProfile = async (req, res) => {
  try {
    const staff = await StaffModel.findById(req.user.userId)
      .select("-password")
      .populate('createdBy', 'name email');

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff profile not found"
      });
    }

    res.status(200).json({
      status: true,
      message: "Profile retrieved successfully",
      data: staff
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error fetching profile",
      error: error.message
    });
  }
};

export const updateMyProfile = async (req, res) => {
  try {
    const { name, mobile, department } = req.body;

    const staff = await StaffModel.findById(req.user.userId);

    if (!staff) {
      return res.status(404).json({
        status: false,
        message: "Staff profile not found"
      });
    }

    if (name) staff.name = name;
    if (mobile) staff.mobile = mobile;
    if (department) staff.department = department;

    await staff.save();

    res.status(200).json({
      status: true,
      message: "Profile updated successfully",
      data: {
        id: staff._id,
        name: staff.name,
        email: staff.email,
        mobile: staff.mobile,
        department: staff.department,
        role: staff.role
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Error updating profile",
      error: error.message
    });
  }
};
