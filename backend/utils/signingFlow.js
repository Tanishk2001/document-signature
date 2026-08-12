// Shared sequential-signing logic. A signer may only open/sign their link
// once every signer with a lower `order` has status "signed" — this is what
// makes the signing order actually sequential rather than cosmetic.
const Signer = require("../models/Signer");
const { sendSignRequestEmail, sendReminderEmail } = require("./mailer");

// A signer stops being reminded after this many nudges — avoids spamming
// someone who's just not going to sign. A human can still trigger one more
// manually via POST /api/docs/:id/remind regardless of this cap.
const MAX_AUTO_REMINDERS = 3;

/**
 * True if `signer` is allowed to act right now, i.e. every earlier-order
 * signer on the same document has already signed.
 */
async function isSignersTurn(signer) {
  const blockers = await Signer.countDocuments({
    documentId: signer.documentId,
    order: { $lt: signer.order },
    status: { $ne: "signed" },
  });
  return blockers === 0;
}

/** The signer currently blocking progress (lowest order, not yet signed/declined), or null if all done. */
async function getCurrentSigner(documentId) {
  return Signer.findOne({ documentId, status: { $nin: ["signed", "declined"] } }).sort({ order: 1 });
}

/** Emails a signer their link and marks them "sent". No-op if already sent/signed. */
async function notifySigner(signer, { docName, clientUrl }) {
  if (signer.status !== "pending") return signer;
  const signUrl = `${clientUrl}/sign/${signer.token}`;
  await sendSignRequestEmail({ to: signer.email, docName, signUrl });
  signer.status = "sent";
  await signer.save();
  return signer;
}

/** Kicks off the chain: emails the order=1 signer. Call once when the envelope is sent. */
async function notifyFirstSigner(documentId, { docName, clientUrl }) {
  const first = await Signer.findOne({ documentId, order: 1 });
  if (!first) return null;
  return notifySigner(first, { docName, clientUrl });
}

/** Call after a signer completes signing: advances the chain to the next signer, if any. */
async function notifyNextSigner(documentId, { docName, clientUrl }) {
  const next = await getCurrentSigner(documentId);
  if (!next) return null; // everyone has signed
  return notifySigner(next, { docName, clientUrl });
}

/**
 * Emails a reminder to `signer` (who must already be "sent" or "viewed" —
 * i.e. they got their link but haven't acted) and bumps their reminder
 * count. Returns null if the signer isn't in a reminder-eligible state.
 */
async function remindSigner(signer, { docName, clientUrl }) {
  if (signer.status !== "sent" && signer.status !== "viewed") return null;
  const signUrl = `${clientUrl}/sign/${signer.token}`;
  const reminderNumber = signer.remindersSentCount + 1;
  await sendReminderEmail({ to: signer.email, docName, signUrl, reminderNumber });
  signer.remindersSentCount = reminderNumber;
  signer.lastReminderAt = new Date();
  await signer.save();
  return signer;
}

/** Reminds whichever signer is currently blocking the chain, ignoring the auto-reminder cap (for a manual "send reminder" button). */
async function remindCurrentSigner(documentId, { docName, clientUrl }) {
  const current = await getCurrentSigner(documentId);
  if (!current) return null;
  return remindSigner(current, { docName, clientUrl });
}

module.exports = {
  isSignersTurn,
  getCurrentSigner,
  notifySigner,
  notifyFirstSigner,
  notifyNextSigner,
  remindSigner,
  remindCurrentSigner,
  MAX_AUTO_REMINDERS,
};
