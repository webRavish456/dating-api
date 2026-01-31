/**
 * Email OTP – Nodemailer se user ke email pe OTP bhejna.
 * SMTP config DB se aata hai (settingsService); env fallback.
 */

import nodemailer from 'nodemailer';
import { getEmailConfig } from './settingsService.js';

/** Transporter DB/config se – SMTP set ho to banate hain */
async function getTransporter() {
  const cfg = await getEmailConfig();
  if (!cfg.enabled || !cfg.smtpHost || !cfg.smtpUsername || !cfg.smtpPassword) return null;
  return nodemailer.createTransport({
    host: cfg.smtpHost,
    port: Number(cfg.smtpPort) || 587,
    secure: cfg.smtpPort === '465',
    auth: { user: cfg.smtpUsername, pass: cfg.smtpPassword },
  });
}

/**
 * Email pe OTP bhejo (login/signup).
 * SMTP set hai to mail jayega, nahi to console pe OTP log (dev).
 * @param {string} email - User ka email
 * @param {string} otpCode - OTP code
 * @returns {{ success: boolean, messageId?: string, error?: string }}
 */
export const sendOTPEmail = async (email, otpCode) => {
  try {
    const transporter = await getTransporter();
    const cfg = await getEmailConfig();
    const fromEmail = (cfg && cfg.fromEmail) || 'noreply@datingapp.com';
    if (!transporter) {
      console.log('\n--- Email OTP (SMTP not set – check console) ---');
      console.log('To:', email);
      console.log('OTP:', otpCode);
      console.log('Valid for: 5 minutes\n');
      return { success: true, messageId: 'console' };
    }

    const info = await transporter.sendMail({
      from: fromEmail,
      to: email,
      subject: 'Your login OTP - Dating App',
      text: `Your OTP for Dating App login is: ${otpCode}. Valid for 5 minutes. Do not share with anyone.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; background: #f9f9f9; border-radius: 8px;">
          <h2 style="color: #e91e63;">Login OTP</h2>
          <p style="font-size: 16px; color: #333;">Your one-time password is:</p>
          <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #e91e63;">${otpCode}</p>
          <p style="font-size: 14px; color: #666;">Valid for 5 minutes. Do not share with anyone.</p>
          <p style="font-size: 12px; color: #999; margin-top: 24px;">Dating App Team</p>
        </div>
      `,
    });

    console.log('OTP email sent to', email, info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('sendOTPEmail error:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Welcome email – optional, abhi bhi simple.
 */
export const sendWelcomeEmail = async (email, name) => {
  try {
    const transporter = await getTransporter();
    const cfg = await getEmailConfig();
    const fromEmail = (cfg && cfg.fromEmail) || 'noreply@datingapp.com';
    if (!transporter) {
      console.log('\n--- Welcome email (SMTP not set) --- To:', email, 'Name:', name, '\n');
      return { success: true, messageId: 'console' };
    }
    const info = await transporter.sendMail({
      from: fromEmail,
      to: email,
      subject: 'Welcome to Dating App!',
      text: `Hi ${name}, Welcome to Dating App!`,
      html: `<p>Hi <strong>${name}</strong>,</p><p>Welcome to Dating App!</p>`,
    });
    console.log('Welcome email sent to', email);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('sendWelcomeEmail error:', error);
    return { success: false, error: error.message };
  }
};
