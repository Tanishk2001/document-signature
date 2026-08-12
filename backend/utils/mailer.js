// Day 9: Email + Public Signature Links
const nodemailer = require("nodemailer");

let transporter = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

/**
 * Sends the "please sign this document" email. If SMTP isn't configured
 * (e.g. during local dev), it just logs the link to the console so the
 * signing flow can still be tested end-to-end (Day 9 mock mode).
 */
async function sendSignRequestEmail({ to, docName, signUrl }) {
  const subject = `Please sign: ${docName}`;
  const text = `You have been asked to sign "${docName}".\n\nOpen this link to review and sign:\n${signUrl}`;

  if (!transporter) {
    console.log("📧 [MOCK EMAIL] To:", to);
    console.log("📧 [MOCK EMAIL] Subject:", subject);
    console.log("📧 [MOCK EMAIL] Link:", signUrl);
    return { mocked: true };
  }

  return transporter.sendMail({
    from: process.env.SMTP_FROM || "no-reply@docsign.local",
    to,
    subject,
    text,
  });
}

/**
 * Sends a reminder nudge to a signer who was already emailed their link
 * but hasn't signed yet. Same mock-mode fallback as sendSignRequestEmail.
 */
async function sendReminderEmail({ to, docName, signUrl, reminderNumber }) {
  const subject = `Reminder: please sign "${docName}"`;
  const text = `This is a reminder that you still need to sign "${docName}".\n\nOpen this link to review and sign:\n${signUrl}`;

  if (!transporter) {
    console.log("📧 [MOCK EMAIL] Reminder #" + reminderNumber, "To:", to);
    console.log("📧 [MOCK EMAIL] Subject:", subject);
    console.log("📧 [MOCK EMAIL] Link:", signUrl);
    return { mocked: true };
  }

  return transporter.sendMail({
    from: process.env.SMTP_FROM || "no-reply@docsign.local",
    to,
    subject,
    text,
  });
}

module.exports = { sendSignRequestEmail, sendReminderEmail };
