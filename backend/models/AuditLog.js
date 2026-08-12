// Day 10: Audit Trail
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", required: true },
    action: {
      type: String,
      enum: [
        "DOCUMENT_UPLOADED",
        "DOCUMENT_VIEWED",
        "SIGNATURE_FIELD_ADDED",
        "SIGNATURE_FIELD_REMOVED",
        "SIGN_LINK_GENERATED",
        "SIGN_LINK_OPENED",
        "DOCUMENT_SIGNED",
        "DOCUMENT_REJECTED",
        "DOCUMENT_FINALIZED",
        "CERTIFICATE_GENERATED",
        "REMINDER_SENT",
      ],
      required: true,
    },
    performedBy: { type: String, default: "anonymous" }, // email or "anonymous" for public signer
    ipAddress: { type: String },
    userAgent: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
