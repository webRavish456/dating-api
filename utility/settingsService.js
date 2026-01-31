/**
 * App settings (Email, Razorpay) – DB se read/write.
 * Agar DB mein nahi mile to process.env se fallback.
 */

import AppSettings from '../models/AppSettings.js';

const SETTINGS_ID = 'global';

async function getDoc() {
  let doc = await AppSettings.findById(SETTINGS_ID).lean();
  if (!doc) {
    doc = await AppSettings.findOneAndUpdate(
      { _id: SETTINGS_ID },
      { $setOnInsert: { _id: SETTINGS_ID } },
      { upsert: true, new: true }
    ).lean();
  }
  return doc;
}

/** Email config – DB first, else env */
export async function getEmailConfig() {
  const doc = await getDoc();
  const e = doc.email || {};
  const hasDb = e.smtpHost && e.smtpUser && e.smtpPass;
  if (hasDb) {
    return {
      smtpHost: e.smtpHost,
      smtpPort: e.smtpPort || '587',
      smtpUsername: e.smtpUser,
      smtpPassword: e.smtpPass,
      fromEmail: e.fromEmail || e.smtpUser,
      enabled: e.enabled !== false,
    };
  }
  const host = process.env.SMTP_HOST || '';
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || '';
  return {
    smtpHost: host,
    smtpPort: process.env.SMTP_PORT || '587',
    smtpUsername: user,
    smtpPassword: pass,
    fromEmail: process.env.FROM_EMAIL || user || '',
    enabled: !!(host && user && pass),
  };
}

/** Razorpay config – DB first, else env */
export async function getRazorpayConfig() {
  const doc = await getDoc();
  const r = doc.razorpay || {};
  const hasDb = r.keyId && r.apiSecret;
  if (hasDb) {
    return {
      keyId: r.keyId,
      apiSecret: r.apiSecret,
      webhookSecret: r.webhookSecret || '',
      enabled: r.enabled !== false,
    };
  }
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const apiSecret = process.env.RAZORPAY_API_SECRET || '';
  return {
    keyId,
    apiSecret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    enabled: !!(keyId && apiSecret),
  };
}

/** Email config DB mein save */
export async function setEmailConfig(data) {
  await AppSettings.findByIdAndUpdate(
    SETTINGS_ID,
    {
      $set: {
        'email.smtpHost': data.smtpHost,
        'email.smtpPort': data.smtpPort || '587',
        'email.smtpUser': data.smtpUsername,
        'email.smtpPass': data.smtpPassword,
        'email.fromEmail': data.fromEmail,
        'email.enabled': data.enabled !== false,
      },
    },
    { upsert: true, new: true }
  );
}

/** Razorpay config DB mein save */
export async function setRazorpayConfig(data) {
  await AppSettings.findByIdAndUpdate(
    SETTINGS_ID,
    {
      $set: {
        'razorpay.keyId': data.keyId,
        'razorpay.apiSecret': data.apiSecret,
        'razorpay.webhookSecret': data.webhookSecret || '',
        'razorpay.enabled': data.enabled !== false,
      },
    },
    { upsert: true, new: true }
  );
}

/** Razorpay instance – config DB/env se */
export async function getRazorpayInstance() {
  const { keyId, apiSecret, enabled } = await getRazorpayConfig();
  if (!enabled || !keyId || !apiSecret) return null;
  const Razorpay = (await import('razorpay')).default;
  return new Razorpay({ key_id: keyId, key_secret: apiSecret });
}
