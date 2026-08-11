// Day 5: Signature Schema & Logic
const mongoose = require("mongoose");

const signatureSchema = new mongoose.Schema(
  {
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", required: true },

    // Which recipient this field belongs to — multi-signer update.
    // Each field is assigned to exactly one Signer, so a 3-recipient
    // envelope can have fields scattered across all 3 without collision.
    signerId: { type: mongoose.Schema.Types.ObjectId, ref: "Signer", required: true },

    // Kept for quick display without populating Signer on every read.
    signerName: { type: String, required: true },
    signerEmail: { type: String },

    // Position stored as PERCENTAGES (0-100) of page width/height so the
    // signature renders correctly regardless of screen size (see Day 6 notes
    // on coordinate systems).
    x: { type: Number, required: true }, // % from left
    y: { type: Number, required: true }, // % from top
    page: { type: Number, required: true, default: 1 },

    // Which field type was dragged from the palette (Signature, Initial,
    // Stamp, Date Signed, Name, First Name, Last Name, Email, Company,
    // Title, Text, Checkbox) - mirrors DocuSign's field palette.
    fieldType: {
      type: String,
      enum: [
        "signature",
        "initial",
        "stamp",
        "date",
        "name",
        "firstName",
        "lastName",
        "email",
        "company",
        "title",
        "text",
        "checkbox",
      ],
      default: "signature",
    },

    // The actual content submitted by the signer: typed text (MVP),
    // "true"/"false" for checkboxes, or a base64 PNG (drawn signature)
    type: { type: String, enum: ["text", "image"], default: "text" },
    value: { type: String, required: true },

    status: { type: String, enum: ["pending", "signed"], default: "pending" },
    signedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Signature", signatureSchema);
