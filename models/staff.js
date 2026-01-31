import mongoose from "mongoose";

const staffSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    mobile: { 
      type: String,
      unique: true,
      required: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['super_admin', 'admin', 'moderator', 'cms_admin'],
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    department: {
      type: String,
      default: 'Operations',
    },
    permissions: {
      users: {
        view: { type: Boolean, default: false },
        edit: { type: Boolean, default: false },
        delete: { type: Boolean, default: false },
        ban: { type: Boolean, default: false }
      },
      reports: {
        view: { type: Boolean, default: false },
        moderate: { type: Boolean, default: false }
      },
      matches: {
        view: { type: Boolean, default: false },
        moderate: { type: Boolean, default: false }
      },
      cms: {
        view: { type: Boolean, default: false },
        edit: { type: Boolean, default: false },
        publish: { type: Boolean, default: false }
      },
      plans: {
        view: { type: Boolean, default: false },
        edit: { type: Boolean, default: false }
      },
      payments: {
        view: { type: Boolean, default: false },
        configure: { type: Boolean, default: false }
      },
      analytics: {
        view: { type: Boolean, default: false }
      },
      support: {
        view: { type: Boolean, default: false },
        respond: { type: Boolean, default: false }
      },
      staff: {
        view: { type: Boolean, default: false },
        manage: { type: Boolean, default: false }
      }
    },
    loginHistory: [{
      loginTime: { type: Date, default: Date.now },
      ipAddress: String,
      userAgent: String,
      logoutTime: Date,
      sessionDuration: Number
    }],
    lastLogin: {
      timestamp: Date,
      ipAddress: String,
      userAgent: String
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Staff',
      required: function() {
        return this.role !== 'super_admin';
      }
    }
  },
  { timestamps: true }
);

staffSchema.pre('save', function(next) {
  if (this.isNew || this.isModified('role')) {
    this.setDefaultPermissions();
  }
  next();
});

staffSchema.methods.setDefaultPermissions = function() {
  const role = this.role;

  this.permissions = {
    users: { view: false, edit: false, delete: false, ban: false },
    reports: { view: false, moderate: false },
    matches: { view: false, moderate: false },
    cms: { view: false, edit: false, publish: false },
    plans: { view: false, edit: false },
    payments: { view: false, configure: false },
    analytics: { view: false },
    support: { view: false, respond: false },
    staff: { view: false, manage: false }
  };

  switch (role) {
    case 'super_admin':
      Object.keys(this.permissions).forEach(module => {
        Object.keys(this.permissions[module]).forEach(permission => {
          this.permissions[module][permission] = true;
        });
      });
      break;

    case 'admin':
      this.permissions.users = { view: true, edit: true, delete: true, ban: true };
      this.permissions.reports = { view: true, moderate: true };
      this.permissions.matches = { view: true, moderate: true };
      this.permissions.cms = { view: true, edit: true, publish: true };
      this.permissions.plans = { view: true, edit: true };
      this.permissions.payments = { view: true, configure: true };
      this.permissions.analytics = { view: true };
      this.permissions.support = { view: true, respond: true };
      this.permissions.staff = { view: true, manage: false };
      break;

    case 'moderator':
      this.permissions.users = { view: true, edit: false, delete: false, ban: true };
      this.permissions.reports = { view: true, moderate: true };
      this.permissions.matches = { view: true, moderate: true };
      this.permissions.support = { view: true, respond: true };
      break;

    case 'cms_admin':
      this.permissions.cms = { view: true, edit: true, publish: true };
      this.permissions.analytics = { view: true };
      break;
  }
};

staffSchema.methods.hasPermission = function(module, action) {
  if (this.role === 'super_admin') return true;
  return this.permissions[module] && this.permissions[module][action] === true;
};

staffSchema.methods.logLogin = function(ipAddress, userAgent) {
  this.lastLogin = {
    timestamp: new Date(),
    ipAddress,
    userAgent
  };

  this.loginHistory.push({
    loginTime: new Date(),
    ipAddress,
    userAgent
  });

  if (this.loginHistory.length > 50) {
    this.loginHistory = this.loginHistory.slice(-50);
  }
};

staffSchema.methods.logLogout = function() {
  if (this.loginHistory.length > 0) {
    const lastLogin = this.loginHistory[this.loginHistory.length - 1];
    if (!lastLogin.logoutTime) {
      lastLogin.logoutTime = new Date();
      lastLogin.sessionDuration = Math.round((lastLogin.logoutTime - lastLogin.loginTime) / (1000 * 60));
    }
  }
};

const Staff = mongoose.model("Staff", staffSchema);

export default Staff;
