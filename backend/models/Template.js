// Template model — the "upload once, reuse the layout" gap toward Odoo
// Sign / DocuSign templates. A Template stores the PDF plus a field layout
// keyed by ROLE NAME ("Signer 1", "Signer 2", ...) instead of a real
// Signer document. Roles carry the signing order. When someone actually
// uses the template (routes/templates.js POST /:id/use), each role gets
// mapped to a real Signer + real Signature fields on a brand-new Document —
// the template itself is never touched by that process, so it stays
// reusable for the next contract.
const mongoose = require("mongoose");

const templateFieldSchema = new mongoose.Schema({
  // Which role this field belongs to — matches `role` on one entry in
  // `roles` below. Not a hard foreign key (roles can be renamed), kept in
  // sync by routes/templates.js whenever a role is renamed or removed.
  role: { type: String, required: true },

  // Same percentage coordinate system as Signature (models/Signature.js) —
  // 0-100 of page width/height, independent of screen size.
  x: { type: Number, required: true },
  y: { type: Number, required: true },
  page: { type: Number, required: true, default: 1 },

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
});

const templateRoleSchema = new mongoose.Schema({
  role: { type: String, required: true }, // e.g. "Signer 1", "Landlord", "Client"
  // 1-based position in the signing sequence — mirrors Signer.order, so
  // "use template" can create Signers with the same sequential enforcement
  // that real envelopes already have.
  order: { type: Number, required: true },
});

const templateSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    name: { type: String, required: true, trim: true },
    originalName: { type: String, required: true }, // original uploaded PDF filename
    filePath: { type: String, required: true }, // relative path under backend/templates
    mimeType: { type: String, default: "application/pdf" },
    size: { type: Number },

    roles: [templateRoleSchema],
    fields: [templateFieldSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Template", templateSchema);
