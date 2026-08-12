// Reusable templates — Gap #1 toward Odoo Sign/DocuSign parity.
// A template is a PDF + a field layout keyed by ROLE ("Signer 1", "Signer
// 2", ...) instead of a fixed person. "Use template" (bottom of this file)
// is where a role gets bound to an actual name/email for one specific
// envelope — the template itself never changes, so it's reusable for the
// next contract. Mirrors routes/docs.js (upload/list/file) and
// routes/signers.js + routes/signatures.js (role/field CRUD) so the same
// patterns carry over from the non-template flow.
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const Template = require("../models/Template");
const Document = require("../models/Document");
const Signer = require("../models/Signer");
const Signature = require("../models/Signature");
const requireAuth = require("../middleware/auth");
const { logAudit } = require("../middleware/audit");

const router = express.Router();

// Template PDFs live in their own directory, separate from backend/uploads
// (which holds live envelope copies) — a template's source file should
// never be mutated or deleted by anything that happens to an envelope.
const templateDir = path.join(__dirname, "..", "templates");
if (!fs.existsSync(templateDir)) fs.mkdirSync(templateDir, { recursive: true });
const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Same placeholder text as routes/signatures.js, so a field dropped from a
// template looks identical to one placed by hand once it lands on a real
// envelope.
const FIELD_PLACEHOLDERS = {
  signature: "Sign here",
  initial: "Initial",
  stamp: "Stamp",
  date: "Date Signed",
  name: "Name",
  firstName: "First Name",
  lastName: "Last Name",
  email: "Email Address",
  company: "Company",
  title: "Title",
  text: "Text",
  checkbox: "Checkbox",
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, templateDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

function pdfFileFilter(req, file, cb) {
  if (file.mimetype !== "application/pdf") {
    return cb(new Error("Only PDF files are allowed."));
  }
  cb(null, true);
}

const upload = multer({ storage, fileFilter: pdfFileFilter, limits: { fileSize: 30 * 1024 * 1024 } });

async function ownedTemplate(id, ownerId) {
  return Template.findOne({ _id: id, owner: ownerId });
}

// POST /api/templates/upload  (protected) - upload a PDF, starts with one
// role ("Signer 1") so the builder always has something to place fields for.
router.post("/upload", requireAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded (field name must be 'file')." });

    const template = await Template.create({
      owner: req.user.id,
      name: (req.body.name || "").trim() || req.file.originalname.replace(/\.pdf$/i, ""),
      originalName: req.file.originalname,
      filePath: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      roles: [{ role: "Signer 1", order: 1 }],
    });

    res.status(201).json(template);
  } catch (err) {
    console.error("Template upload failed:", err);
    res.status(500).json({ message: `Upload failed: ${err.message}` });
  }
});

// GET /api/templates  (protected) - list this user's templates
router.get("/", requireAuth, async (req, res) => {
  try {
    const templates = await Template.find({ owner: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json(templates);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch templates.", error: err.message });
  }
});

// GET /api/templates/:id  (protected)
router.get("/:id", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });
  res.json(template);
});

// GET /api/templates/:id/file  (protected) - stream the PDF for react-pdf
router.get("/:id/file", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });
  res.sendFile(path.join(templateDir, template.filePath));
});

// PATCH /api/templates/:id  (protected) - rename
router.patch("/:id", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });
  if (req.body.name != null) {
    const trimmed = req.body.name.trim();
    if (!trimmed) return res.status(400).json({ message: "Name can't be empty." });
    template.name = trimmed;
  }
  await template.save();
  res.json(template);
});

// DELETE /api/templates/:id  (protected)
router.delete("/:id", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });
  await Template.deleteOne({ _id: template._id });
  fs.unlink(path.join(templateDir, template.filePath), () => {});
  res.json({ message: "Template deleted." });
});

// --- Roles ---

// POST /api/templates/:id/roles  (protected) body: { role }
router.post("/:id/roles", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const role = (req.body.role || "").trim();
  if (!role) return res.status(400).json({ message: "Role name is required." });
  if (template.roles.some((r) => r.role === role)) {
    return res.status(400).json({ message: "A role with that name already exists on this template." });
  }

  template.roles.push({ role, order: template.roles.length + 1 });
  await template.save();
  res.status(201).json(template.roles);
});

// PATCH /api/templates/:id/roles/:roleId  (protected) body: { role } - rename,
// keeping any fields already assigned to it pointed at the new name.
router.patch("/:id/roles/:roleId", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const roleDoc = template.roles.id(req.params.roleId);
  if (!roleDoc) return res.status(404).json({ message: "Role not found." });

  const newName = (req.body.role || "").trim();
  if (!newName) return res.status(400).json({ message: "Role name is required." });
  if (template.roles.some((r) => r.role === newName && r._id.toString() !== roleDoc._id.toString())) {
    return res.status(400).json({ message: "A role with that name already exists on this template." });
  }

  const oldName = roleDoc.role;
  roleDoc.role = newName;
  template.fields.forEach((f) => {
    if (f.role === oldName) f.role = newName;
  });

  await template.save();
  res.json(template);
});

// DELETE /api/templates/:id/roles/:roleId  (protected) - removes the role,
// drops any fields placed for it, and renumbers the remaining roles 1..N.
router.delete("/:id/roles/:roleId", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const roleDoc = template.roles.id(req.params.roleId);
  if (!roleDoc) return res.status(404).json({ message: "Role not found." });
  if (template.roles.length === 1) {
    return res.status(400).json({ message: "A template needs at least one role." });
  }

  const roleName = roleDoc.role;
  template.fields = template.fields.filter((f) => f.role !== roleName);
  roleDoc.deleteOne();
  template.roles
    .sort((a, b) => a.order - b.order)
    .forEach((r, idx) => {
      r.order = idx + 1;
    });

  await template.save();
  res.json(template);
});

// PATCH /api/templates/:id/roles-reorder  (protected) body: { orderedRoleIds }
router.patch("/:id/roles-reorder", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const { orderedRoleIds } = req.body;
  if (!Array.isArray(orderedRoleIds) || orderedRoleIds.length !== template.roles.length) {
    return res.status(400).json({ message: "orderedRoleIds must include every role exactly once." });
  }

  orderedRoleIds.forEach((id, idx) => {
    const r = template.roles.id(id);
    if (r) r.order = idx + 1;
  });

  await template.save();
  res.json(template.roles);
});

// --- Fields ---

// POST /api/templates/:id/fields  (protected) body: { role, x, y, page, fieldType }
router.post("/:id/fields", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const { role, x, y, page, fieldType } = req.body;
  if (!role || x == null || y == null) {
    return res.status(400).json({ message: "role, x and y are required." });
  }
  if (!template.roles.some((r) => r.role === role)) {
    return res.status(400).json({ message: "Unknown role." });
  }

  template.fields.push({ role, x, y, page: page || 1, fieldType: fieldType || "signature" });
  await template.save();
  res.status(201).json(template.fields[template.fields.length - 1]);
});

// PATCH /api/templates/:id/fields/:fieldId  (protected) - reposition
router.patch("/:id/fields/:fieldId", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const field = template.fields.id(req.params.fieldId);
  if (!field) return res.status(404).json({ message: "Field not found." });

  const { x, y, page } = req.body;
  if (x != null) field.x = x;
  if (y != null) field.y = y;
  if (page != null) field.page = page;

  await template.save();
  res.json(field);
});

// DELETE /api/templates/:id/fields/:fieldId  (protected)
router.delete("/:id/fields/:fieldId", requireAuth, async (req, res) => {
  const template = await ownedTemplate(req.params.id, req.user.id);
  if (!template) return res.status(404).json({ message: "Template not found." });

  const field = template.fields.id(req.params.fieldId);
  if (!field) return res.status(404).json({ message: "Field not found." });

  field.deleteOne();
  await template.save();
  res.json({ message: "Field removed." });
});

// --- Use template: bind roles to real people and spin up a real envelope ---

// POST /api/templates/:id/use  (protected)
// body: { recipients: [{ role, name, email }], subject, message }
// Creates a brand-new Document (its own copy of the PDF, so editing this
// envelope later never touches the template), one Signer per role in the
// template's order (so sequential signing enforcement carries over
// unchanged), and one Signature field per template field, remapped from
// role -> the real signerId. The template itself is untouched — reusable
// for the next contract.
router.post("/:id/use", requireAuth, async (req, res) => {
  try {
    const template = await ownedTemplate(req.params.id, req.user.id);
    if (!template) return res.status(404).json({ message: "Template not found." });

    const { recipients, subject, message } = req.body;
    if (!Array.isArray(recipients) || recipients.length !== template.roles.length) {
      return res.status(400).json({ message: "Provide a name and email for every role in the template." });
    }
    for (const r of recipients) {
      if (!r.role || !r.name?.trim() || !r.email?.trim()) {
        return res.status(400).json({ message: "Every role needs a name and email." });
      }
      if (!template.roles.some((tr) => tr.role === r.role)) {
        return res.status(400).json({ message: `Unknown role: ${r.role}` });
      }
    }

    // Copy the template's PDF into /uploads so this envelope has its own
    // file, independent from the template's source file.
    const ext = path.extname(template.filePath) || ".pdf";
    const newFileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    fs.copyFileSync(path.join(templateDir, template.filePath), path.join(uploadDir, newFileName));

    const doc = await Document.create({
      owner: req.user.id,
      originalName: template.originalName,
      filePath: newFileName,
      mimeType: template.mimeType,
      size: template.size,
      subject: subject || `Complete with DocSign: ${template.originalName}`,
      message: message || "",
    });

    // Role -> real Signer, in the template's signing order.
    const roleToSigner = {};
    const sortedRoles = [...template.roles].sort((a, b) => a.order - b.order);
    for (const roleDef of sortedRoles) {
      const r = recipients.find((x) => x.role === roleDef.role);
      const signer = await Signer.create({
        documentId: doc._id,
        name: r.name.trim(),
        email: r.email.trim(),
        order: roleDef.order,
      });
      roleToSigner[roleDef.role] = signer;
    }

    for (const f of template.fields) {
      const signer = roleToSigner[f.role];
      if (!signer) continue; // shouldn't happen — every field's role is validated above
      await Signature.create({
        documentId: doc._id,
        signerId: signer._id,
        signerName: signer.name,
        signerEmail: signer.email,
        x: f.x,
        y: f.y,
        page: f.page,
        fieldType: f.fieldType,
        type: "text",
        value: FIELD_PLACEHOLDERS[f.fieldType] || "Sign here",
      });
    }

    await logAudit(req, {
      documentId: doc._id,
      action: "DOCUMENT_UPLOADED",
      performedBy: req.user.email,
      metadata: { fromTemplate: template._id, templateName: template.name },
    });

    res.status(201).json({ documentId: doc._id });
  } catch (err) {
    res.status(500).json({ message: "Failed to create envelope from template.", error: err.message });
  }
});

module.exports = router;
