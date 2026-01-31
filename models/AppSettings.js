import mongoose from 'mongoose';

const appSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'global' },
    email: {
      smtpHost: String,
      smtpPort: { type: String, default: '587' },
      smtpUser: String,
      smtpPass: String,
      fromEmail: String,
      enabled: { type: Boolean, default: true },
    },
    razorpay: {
      keyId: String,
      apiSecret: String,
      webhookSecret: String,
      enabled: { type: Boolean, default: true },
    },
  },
  { timestamps: true, _id: false }
);

const AppSettings = mongoose.model('AppSettings', appSettingsSchema);
export default AppSettings;
