import nodemailer from 'nodemailer';
import env from '../config/env.js';

let transporter = null;

// Only filled when NODE_ENV=test and SMTP is not configured.
const testOutbox = [];
export const getTestOutbox = () => testOutbox;
export const clearTestOutbox = () => {
  testOutbox.length = 0;
};

const getTransporter = () => {
  if (!env.email.isConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.email.host,
      port: env.email.port,
      secure: env.email.secure,
      ...(env.email.user && { auth: { user: env.email.user, pass: env.email.pass } }),
    });
  }
  return transporter;
};

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const sendEmail = async ({ to, subject, text, html }) => {
  const mailer = getTransporter();

  if (!mailer && env.nodeEnv === 'test') {
    testOutbox.push({ to, subject, text, sentAt: new Date() }); // lets automated tests read OTPs / reset links
    return;
  }

  if (!mailer) {
    // Development convenience only. assertConfig() forbids this in production.
    console.log(`\n[DEV EMAIL - SMTP not configured]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
    return;
  }

  await mailer.sendMail({ from: env.email.from, to, subject, text, html });
};

export const sendVerificationOtpEmail = async (user, otp) => {
  const minutes = env.otp.expiresMinutes;
  await sendEmail({
    to: user.email,
    subject: 'Your CampusSpace verification code',
    text:
      `Hello ${user.fullName},\n\n` +
      `Your CampusSpace verification code is: ${otp}\n\n` +
      `It expires in ${minutes} minutes. If you did not create an account, you can ignore this email.`,
    html:
      `<p>Hello ${escapeHtml(user.fullName)},</p>` +
      `<p>Your CampusSpace verification code is:</p>` +
      `<p style="font-size:24px;font-weight:bold;letter-spacing:4px">${otp}</p>` +
      `<p>It expires in ${minutes} minutes. If you did not create an account, you can ignore this email.</p>`,
  });
};

export const sendPasswordResetEmail = async (user, resetUrl) => {
  const minutes = env.passwordReset.expiresMinutes;
  await sendEmail({
    to: user.email,
    subject: 'Reset your CampusSpace password',
    text:
      `Hello ${user.fullName},\n\n` +
      `We received a request to reset your password. Open this link to choose a new one:\n${resetUrl}\n\n` +
      `The link expires in ${minutes} minutes and can be used once. If you did not request this, ignore this email.`,
    html:
      `<p>Hello ${escapeHtml(user.fullName)},</p>` +
      `<p>We received a request to reset your password.</p>` +
      `<p><a href="${escapeHtml(resetUrl)}">Choose a new password</a></p>` +
      `<p>The link expires in ${minutes} minutes and can be used once. If you did not request this, ignore this email.</p>`,
  });
};

export const sendBookingCancelledEmail = async (user, details) => {
  const when = `${details.date} ${details.startTime}-${details.endTime}`;
  await sendEmail({
    to: user.email,
    subject: 'Your CampusSpace booking was cancelled',
    text:
      `Hello ${user.fullName},\n\n` +
      `Your booking ${details.bookingCode} for ${details.roomName} (${when}) was cancelled by an administrator.\n` +
      `Reason: ${details.reason}\n\nYou can make a new booking in CampusSpace. We apologise for the inconvenience.`,
    html:
      `<p>Hello ${escapeHtml(user.fullName)},</p>` +
      `<p>Your booking <strong>${escapeHtml(details.bookingCode)}</strong> for ${escapeHtml(details.roomName)} (${escapeHtml(when)}) was cancelled by an administrator.</p>` +
      `<p>Reason: ${escapeHtml(details.reason)}</p>` +
      `<p>You can make a new booking in CampusSpace. We apologise for the inconvenience.</p>`,
  });
};
