// Day 5: Signature Schema & Logic
// Day 6: PDF Editor Integration (save drag-and-drop coordinates)
// Day 8: Generate Final Signed PDF
// Multi-signer update: every field now belongs to a specific Signer, and
// the public endpoints are keyed by that signer's own token. Completing a
// signer's fields advances the envelope to the next signer in the order.
const express = require("express");
const path = require("path");

const Signature = require("../models/Signature");
const Document = require("../models/Document");
const Signer = require("../models/Signer");
const requireAuth = require("../middleware/auth");
const { logAudit } = require("../middleware/audit");
const { embedSignatures } = require("../utils/pdfSign");
const { generateCertificate } = require("../utils/certificate");
const { isSignersTurn, notifyNextSigner } = require("../utils/signingFlow");
const { uploadDir } = require("../config/paths");

const router = express.Router();

// Placeholder text shown on an unfilled field, per DocuSign-style field type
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

// POST /api/signatures  (protected, owner placing a field on their own doc)
// body now requires signerId — which recipient this field belongs to.
router.post("/", requireAuth, async (req, res) => {
  try {
    const { documentId, signerId, x, y, page, type, value, fieldType } = req.body;
    if (!documentId || !signerId || x == null || y == null) {
      return res.status(400).json({ message: "documentId, signerId, x and y are required." });
    }

    const doc = await Document.findOne({ _id: documentId, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });

    const signer = await Signer.findOne({ _id: signerId, documentId });
    if (!signer) return res.status(404).json({ message: "Signer not found on this document." });

    const sig = await Signature.create({
      documentId,
      signerId,
      x,
      y,
      page: page || 1,
      fieldType: fieldType || "signature",
      signerName: signer.name,
      signerEmail: signer.email,
      type: type || "text",
      value: value || FIELD_PLACEHOLDERS[fieldType] || "Sign here",
    });

    await logAudit(req, { documentId, action: "SIGNATURE_FIELD_ADDED", performedBy: req.user.email });

    res.status(201).json(sig);
  } catch (err) {
    res.status(500).json({ message: "Failed to save signature position.", error: err.message });
  }
});

// PATCH /api/signatures/:id  (protected, owner) - Day 6: persist a dragged field's new position
router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const { x, y, page } = req.body;
    const sig = await Signature.findById(req.params.id);
    if (!sig) return res.status(404).json({ message: "Signature field not found." });

    const doc = await Document.findOne({ _id: sig.documentId, owner: req.user.id });
    if (!doc) return res.status(403).json({ message: "Not authorized to edit this field." });

    if (x != null) sig.x = x;
    if (y != null) sig.y = y;
    if (page != null) sig.page = page;
    await sig.save();

    await logAudit(req, {
      documentId: sig.documentId,
      action: "SIGNATURE_FIELD_ADDED",
      performedBy: req.user.email,
      metadata: { repositioned: true, x: sig.x, y: sig.y, page: sig.page },
    });

    res.json(sig);
  } catch (err) {
    res.status(500).json({ message: "Failed to update signature position.", error: err.message });
  }
});

// DELETE /api/signatures/:id  (protected, owner) - remove an unsigned field
// from a document that hasn't been sent/signed yet.
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const sig = await Signature.findById(req.params.id);
    if (!sig) return res.status(404).json({ message: "Signature field not found." });

    const doc = await Document.findOne({ _id: sig.documentId, owner: req.user.id });
    if (!doc) return res.status(403).json({ message: "Not authorized to edit this field." });

    if (doc.sentAt) {
      return res.status(400).json({ message: "Can't remove fields after the envelope has been sent." });
    }
    if (sig.status === "signed") {
      return res.status(400).json({ message: "Can't remove a field that's already been signed." });
    }

    await Signature.deleteOne({ _id: sig._id });

    await logAudit(req, {
      documentId: sig.documentId,
      action: "SIGNATURE_FIELD_REMOVED",
      performedBy: req.user.email,
      metadata: { fieldType: sig.fieldType, x: sig.x, y: sig.y, page: sig.page },
    });

    res.json({ message: "Field removed.", id: sig._id });
  } catch (err) {
    res.status(500).json({ message: "Failed to remove field.", error: err.message });
  }
});

// GET /api/signatures/:documentId  (protected) - all fields for a document (owner view)
router.get("/:documentId", requireAuth, async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.documentId, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });

    const sigs = await Signature.find({ documentId: req.params.documentId }).sort({ createdAt: 1 });
    res.json(sigs);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch signatures.", error: err.message });
  }
});

// --- Public signer endpoints (via that signer's own token) ---

// GET /api/signatures/public/:token - ONLY the fields assigned to this signer
router.get("/public/:token", async (req, res) => {
  const signer = await Signer.findOne({ token: req.params.token });
  if (!signer) return res.status(404).json({ message: "Invalid signing link." });

  const yourTurn = await isSignersTurn(signer);
  if (!yourTurn) return res.status(409).json({ message: "It's not your turn to sign yet." });

  const sigs = await Signature.find({ documentId: signer.documentId, signerId: signer._id }).sort({ createdAt: 1 });
  res.json(sigs);
});

// POST /api/signatures/public/:token/sign - this signer submits their field values.
// body: { signatures: [{ id, value, type }] }
router.post("/public/:token/sign", async (req, res) => {
  try {
    const signer = await Signer.findOne({ token: req.params.token });
    if (!signer) return res.status(404).json({ message: "Invalid signing link." });
    if (signer.status === "signed") return res.status(400).json({ message: "You've already signed this document." });
    if (signer.status === "declined") return res.status(400).json({ message: "This signing link was declined." });

    const yourTurn = await isSignersTurn(signer);
    if (!yourTurn) return res.status(409).json({ message: "It's not your turn to sign yet." });

    const doc = await Document.findById(signer.documentId);
    if (!doc) return res.status(404).json({ message: "Document not found." });
    if (doc.status !== "Pending") {
      return res.status(400).json({ message: `Document already ${doc.status.toLowerCase()}.` });
    }

    const { signatures } = req.body;
    if (!Array.isArray(signatures) || signatures.length === 0) {
      return res.status(400).json({ message: "At least one signature value is required." });
    }

    for (const s of signatures) {
      await Signature.findOneAndUpdate(
        { _id: s.id, documentId: doc._id, signerId: signer._id },
        { value: s.value, type: s.type || "text", status: "signed", signedAt: new Date() }
      );
    }

    const ipAddress =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || req.ip || "unknown";

    signer.status = "signed";
    signer.signedAt = new Date();
    signer.ipAddress = ipAddress;
    signer.userAgent = req.headers["user-agent"] || "unknown";
    await signer.save();

    await logAudit(req, {
      documentId: doc._id,
      action: "DOCUMENT_SIGNED",
      performedBy: signer.email,
      metadata: { signerOrder: signer.order, signerName: signer.name },
    });

    // Advance the chain: email the next signer, or mark the envelope Signed
    // if this was the last one.
    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    const nextSigner = await notifyNextSigner(doc._id, { docName: doc.originalName, clientUrl });

    if (!nextSigner) {
      doc.status = "Signed";
      await doc.save();
    }

    res.json({
      message: "Document signed successfully.",
      allSigned: !nextSigner,
      status: doc.status,
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to submit signature.", error: err.message });
  }
});

// POST /api/signatures/finalize  (protected, owner) - Day 8: embed into real PDF
// body: { documentId }
router.post("/finalize", requireAuth, async (req, res) => {
  try {
    const { documentId } = req.body;
    const doc = await Document.findOne({ _id: documentId, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });
    if (doc.status !== "Signed") {
      return res.status(400).json({ message: "Document must be Signed before finalizing." });
    }

    const signatures = await Signature.find({ documentId: doc._id, status: "signed" });
    const sourcePath = path.join(uploadDir, doc.filePath);
    const outFileName = `signed-${doc._id}.pdf`;

    const outPath = await embedSignatures(sourcePath, signatures, outFileName);
    doc.signedFilePath = outFileName;

    // Certificate of completion — a shareable proof-of-signing page,
    // separate from the signed doc itself, with a hash of the finalized
    // PDF plus each signer's timestamp/IP/user-agent for traceability.
    const signers = await Signer.find({ documentId: doc._id }).sort({ order: 1 });
    const certFileName = `certificate-${doc._id}.pdf`;
    const { hash } = await generateCertificate(doc, signers, outPath, certFileName);
    doc.certificateFilePath = certFileName;
    doc.signedFileHash = hash;

    await doc.save();

    await logAudit(req, { documentId: doc._id, action: "DOCUMENT_FINALIZED", performedBy: req.user.email });
    await logAudit(req, {
      documentId: doc._id,
      action: "CERTIFICATE_GENERATED",
      performedBy: req.user.email,
      metadata: { certificateFilePath: certFileName, signedFileHash: hash },
    });

    res.json({
      message: "Signed PDF and completion certificate generated.",
      signedFilePath: outFileName,
      certificateFilePath: certFileName,
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to finalize PDF.", error: err.message });
  }
});

module.exports = router;
