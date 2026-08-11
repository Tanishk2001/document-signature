// Signer model — one document can now have MANY signers, each with their
// own tokenized link and a position in the signing order. Replaces the old
// single signerName/signerEmail/signToken fields that used to live on
// Document. Sequential enforcement lives in routes/docs.js and
// routes/signatures.js (a signer can't open/sign their link until every
// earlier-order signer has completed theirs).
const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const signerSchema = new mongoose.Schema(
  {
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", required: true },

    name: { type: String, required: true },
    email: { type: String, required: true },

    // 1-based position in the signing sequence. Signer with order=1 always
    // gets emailed first; order=2 is emailed only once order=1 has signed.
    order: { type: Number, required: true },

    token: { type: String, default: () => uuidv4(), unique: true },

    status: {
      type: String,
      enum: ["pending", "sent", "viewed", "signed", "declined"],
      default: "pending",
    },
    signedAt: { type: Date, default: null },
    declineReason: { type: String, default: null },

    // Reminder tracking — how many reminder emails this signer has been
    // sent while blocking the chain, and when the last one went out. Used
    // by utils/reminderScheduler.js to throttle and cap reminders.
    remindersSentCount: { type: Number, default: 0 },
    lastReminderAt: { type: Date, default: null },

    // Captured at signing time for the completion certificate (Odoo/DocuSign-
    // style proof of signing) — filled in by routes/signatures.js.
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { timestamps: true }
);

signerSchema.index({ documentId: 1, order: 1 });

module.exports = mongoose.model("Signer", signerSchema);
