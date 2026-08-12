// Day 3: File Upload API - Document model
// Multi-signer update: signerName/signerEmail/signToken/ownerAlsoSigns are
// gone from here — each recipient is now its own Signer document (see
// models/Signer.js) with its own token and position in the signing order.
const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    originalName: { type: String, required: true },
    filePath: { type: String, required: true }, // relative path under /uploads
    signedFilePath: { type: String, default: null }, // set after finalize (Day 8)
    certificateFilePath: { type: String, default: null }, // completion certificate PDF, set after finalize
    signedFileHash: { type: String, default: null }, // SHA-256 of the finalized signed PDF, for the certificate
    mimeType: { type: String, default: "application/pdf" },
    size: { type: Number },

    // Envelope-level status. "Signed" is only reached once every Signer has
    // signed (see routes/signatures.js); "Rejected" if any signer declines.
    status: {
      type: String,
      enum: ["Pending", "Signed", "Rejected"],
      default: "Pending",
    },
    rejectionReason: { type: String, default: null },

    // "Prepare Envelope" step 3 (Day 9 / DocuSign-style flow)
    subject: { type: String, default: "" },
    message: { type: String, default: "" },
    sentAt: { type: Date, default: null }, // set once the envelope is actually sent
  },
  { timestamps: true }
);

module.exports = mongoose.model("Document", documentSchema);
