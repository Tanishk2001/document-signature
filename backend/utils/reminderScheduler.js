// Scheduled reminders — the automatic half of Gap #3. Runs on a timer
// (wired up in server.js) and, for every envelope that's been sent but
// isn't fully signed/rejected yet, reminds whichever signer is currently
// blocking the chain (see utils/signingFlow.js's getCurrentSigner) —
// throttled so nobody gets reminded more than once per interval, and
// capped at MAX_AUTO_REMINDERS total so a non-responsive signer doesn't
// get spammed forever. A human can still send one more manually via
// POST /api/docs/:id/remind regardless of the cap.
const Document = require("../models/Document");
const AuditLog = require("../models/AuditLog");
const { getCurrentSigner, remindSigner, MAX_AUTO_REMINDERS } = require("./signingFlow");

const REMINDER_INTERVAL_HOURS = Number(process.env.REMINDER_INTERVAL_HOURS) || 72;

async function runReminderSweep() {
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const cutoff = new Date(Date.now() - REMINDER_INTERVAL_HOURS * 60 * 60 * 1000);

  const pendingDocs = await Document.find({ status: "Pending", sentAt: { $ne: null } });
  let remindedCount = 0;

  for (const doc of pendingDocs) {
    const current = await getCurrentSigner(doc._id);
    if (!current) continue;
    if (current.status !== "sent" && current.status !== "viewed") continue;
    if (current.remindersSentCount >= MAX_AUTO_REMINDERS) continue;

    const lastTouch = current.lastReminderAt || current.updatedAt;
    if (lastTouch && lastTouch > cutoff) continue; // reminded (or first sent) too recently

    const reminded = await remindSigner(current, { docName: doc.originalName, clientUrl });
    if (!reminded) continue;

    await AuditLog.create({
      documentId: doc._id,
      action: "REMINDER_SENT",
      performedBy: "system",
      metadata: { signerEmail: reminded.email, order: reminded.order, reminderNumber: reminded.remindersSentCount, automatic: true },
    });
    remindedCount += 1;
  }

  return remindedCount;
}

/** Starts the recurring sweep. Call once from server.js after connecting to Mongo. */
function startReminderScheduler() {
  const checkEvery = 60 * 60 * 1000; // sweep runs hourly; REMINDER_INTERVAL_HOURS controls per-signer throttling above
  setInterval(() => {
    runReminderSweep().catch((err) => console.error("Reminder sweep failed:", err.message));
  }, checkEvery);
  console.log(`⏰ Reminder scheduler started (checks hourly, reminds every ${REMINDER_INTERVAL_HOURS}h, max ${MAX_AUTO_REMINDERS}/signer).`);
}

module.exports = { runReminderSweep, startReminderScheduler };
