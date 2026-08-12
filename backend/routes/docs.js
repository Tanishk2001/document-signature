// Day 3: File Upload API
// Day 4: View & List Documents
// Day 9: Tokenized public signature links
// Day 11: Signature status updates (accept/reject)
// Multi-signer update: public signing routes are now keyed by a per-SIGNER
// token (not a single per-document token), and enforce signing order.
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const Document = require("../models/Document");
const Signer = require("../models/Signer");
const requireAuth = require("../middleware/auth");
const { logAudit } = require("../middleware/audit");
const { isSignersTurn, notifyFirstSigner, remindCurrentSigner } = require("../utils/signingFlow");

const router = express.Router();

// --- Multer setup: only accept PDFs, 15MB max ---
const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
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

// POST /api/docs/upload  (protected)
router.post("/upload", requireAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded (field name must be 'file')." });

    const doc = await Document.create({
      owner: req.user.id,
      originalName: req.file.originalname,
      filePath: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });

    await logAudit(req, {
      documentId: doc._id,
      action: "DOCUMENT_UPLOADED",
      performedBy: req.user.email,
    });

    res.status(201).json(doc);
  } catch (err) {
    console.error("Upload failed:", err); // real cause was previously swallowed — surfaces in the backend terminal now
    res.status(500).json({ message: `Upload failed: ${err.message}` });
  }
});

// GET /api/docs  (protected) - list current user's documents, optional ?status= filter.
// Includes a lightweight signer summary (name/order/status) for the Inbox
// "Signed 2 of 3" style progress display.
router.get("/", requireAuth, async (req, res) => {
  try {
    const filter = { owner: req.user.id };
    if (req.query.status) filter.status = req.query.status;
    const docs = await Document.find(filter).sort({ createdAt: -1 }).lean();

    const docIds = docs.map((d) => d._id);
    const allSigners = await Signer.find({ documentId: { $in: docIds } }).sort({ order: 1 }).lean();
    const byDoc = {};
    for (const s of allSigners) {
      const key = String(s.documentId);
      (byDoc[key] = byDoc[key] || []).push({ name: s.name, email: s.email, order: s.order, status: s.status });
    }

    res.json(docs.map((d) => ({ ...d, signers: byDoc[String(d._id)] || [] })));
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch documents.", error: err.message });
  }
});

// GET /api/docs/:id  (protected) - metadata for one document (owner only)
router.get("/:id", requireAuth, async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });

    await logAudit(req, { documentId: doc._id, action: "DOCUMENT_VIEWED", performedBy: req.user.email });
    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch document.", error: err.message });
  }
});

// GET /api/docs/:id/file  (protected) - stream the raw PDF for react-pdf
router.get("/:id/file", requireAuth, async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
  if (!doc) return res.status(404).json({ message: "Document not found." });
  res.sendFile(path.join(uploadDir, doc.filePath));
});

// GET /api/docs/:id/signed-file  (protected) - download the finalized signed PDF
router.get("/:id/signed-file", requireAuth, async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
  if (!doc || !doc.signedFilePath) return res.status(404).json({ message: "Signed file not available." });
  res.download(path.join(__dirname, "..", "signed", path.basename(doc.signedFilePath)));
});

// GET /api/docs/:id/certificate  (protected) - download the completion certificate PDF
router.get("/:id/certificate", requireAuth, async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
  if (!doc || !doc.certificateFilePath) return res.status(404).json({ message: "Certificate not available." });
  res.download(path.join(__dirname, "..", "signed", path.basename(doc.certificateFilePath)));
});

// PATCH /api/docs/:id/message  (protected) - save subject/message before sending.
// Recipients themselves are managed via /api/signers now.
router.patch("/:id/message", requireAuth, async (req, res) => {
  try {
    const { subject, message } = req.body;
    const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });

    if (subject != null) doc.subject = subject;
    if (message != null) doc.message = message;
    await doc.save();

    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: "Failed to save message.", error: err.message });
  }
});

// POST /api/docs/:id/send  (protected) - final "Finish" step: emails the
// FIRST signer in the order. Later signers are emailed automatically as
// each earlier one completes (see utils/signingFlow.js).
router.post("/:id/send", requireAuth, async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });

    const signerCount = await Signer.countDocuments({ documentId: doc._id });
    if (signerCount === 0) {
      return res.status(400).json({ message: "Add at least one recipient before sending." });
    }

    doc.sentAt = new Date();
    await doc.save();

    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    const firstSigner = await notifyFirstSigner(doc._id, { docName: doc.originalName, clientUrl });

    await logAudit(req, {
      documentId: doc._id,
      action: "SIGN_LINK_GENERATED",
      performedBy: req.user.email,
      metadata: { signerEmail: firstSigner?.email, order: 1, totalSigners: signerCount },
    });

    res.json({ message: "Envelope sent.", firstSignerEmail: firstSigner?.email });
  } catch (err) {
    res.status(500).json({ message: "Failed to send envelope.", error: err.message });
  }
});

// POST /api/docs/:id/remind  (protected) - manually nudge whichever signer
// is currently blocking the chain (already emailed their link, hasn't
// signed yet). Bypasses the automatic reminder cap — see
// utils/reminderScheduler.js for the scheduled version of this.
router.post("/:id/remind", requireAuth, async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });
    if (!doc.sentAt) return res.status(400).json({ message: "This envelope hasn't been sent yet." });
    if (doc.status !== "Pending") return res.status(400).json({ message: `Document already ${doc.status.toLowerCase()}.` });

    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    const reminded = await remindCurrentSigner(doc._id, { docName: doc.originalName, clientUrl });
    if (!reminded) {
      return res.status(400).json({ message: "No signer is currently waiting on a reminder (they may not have opened their link yet, or all have signed)." });
    }

    await logAudit(req, {
      documentId: doc._id,
      action: "REMINDER_SENT",
      performedBy: req.user.email,
      metadata: { signerEmail: reminded.email, order: reminded.order, reminderNumber: reminded.remindersSentCount },
    });

    res.json({ message: `Reminder sent to ${reminded.name} (${reminded.email}).`, signerEmail: reminded.email });
  } catch (err) {
    res.status(500).json({ message: "Failed to send reminder.", error: err.message });
  }
});

// --- Public (unauthenticated) routes for the external signer, via their own token ---

// GET /api/docs/sign/:token - fetch doc + this signer's info for the landing page
router.get("/sign/:token", async (req, res) => {
  const signer = await Signer.findOne({ token: req.params.token });
  if (!signer) return res.status(404).json({ message: "Invalid or expired signing link." });
  const doc = await Document.findById(signer.documentId);
  if (!doc) return res.status(404).json({ message: "Invalid or expired signing link." });

  const yourTurn = await isSignersTurn(signer);
  if (!yourTurn) {
    const blocker = await Signer.findOne({
      documentId: signer.documentId,
      order: { $lt: signer.order },
      status: { $ne: "signed" },
    }).sort({ order: 1 });
    return res.status(409).json({
      message: "It's not your turn to sign yet.",
      waitingOn: blocker?.name || "an earlier signer",
    });
  }

  if (signer.status === "sent") {
    signer.status = "viewed";
    await signer.save();
  }

  await logAudit(req, { documentId: doc._id, action: "SIGN_LINK_OPENED", performedBy: signer.email });

  res.json({
    id: doc._id,
    originalName: doc.originalName,
    status: doc.status,
    signerName: signer.name,
    signerStatus: signer.status,
    signerOrder: signer.order,
    signedFileReady: !!doc.signedFilePath,
  });
});

// GET /api/docs/sign/:token/file - stream the PDF publicly (token acts as auth)
router.get("/sign/:token/file", async (req, res) => {
  const signer = await Signer.findOne({ token: req.params.token });
  if (!signer) return res.status(404).json({ message: "Invalid or expired signing link." });
  const doc = await Document.findById(signer.documentId);
  if (!doc) return res.status(404).json({ message: "Invalid or expired signing link." });
  res.sendFile(path.join(uploadDir, doc.filePath));
});

// GET /api/docs/sign/:token/signed-file - once the envelope is fully signed
// and finalized, any signer on it can download the completed PDF with this
// same token (matches the "It's signed! Download" moment on the signer's
// own confirmation screen — no login required, same as the rest of this
// flow).
router.get("/sign/:token/signed-file", async (req, res) => {
  const signer = await Signer.findOne({ token: req.params.token });
  if (!signer) return res.status(404).json({ message: "Invalid or expired signing link." });
  const doc = await Document.findById(signer.documentId);
  if (!doc || !doc.signedFilePath) return res.status(404).json({ message: "Signed file not available yet." });
  res.download(path.join(__dirname, "..", "signed", path.basename(doc.signedFilePath)), doc.originalName);
});

// POST /api/docs/sign/:token/reject - signer declines with a reason. Halts
// the whole envelope (later signers are never notified).
router.post("/sign/:token/reject", async (req, res) => {
  const { reason } = req.body;
  const signer = await Signer.findOne({ token: req.params.token });
  if (!signer) return res.status(404).json({ message: "Invalid or expired signing link." });
  const doc = await Document.findById(signer.documentId);
  if (!doc) return res.status(404).json({ message: "Invalid or expired signing link." });

  signer.status = "declined";
  signer.declineReason = reason || "No reason provided.";
  await signer.save();

  doc.status = "Rejected";
  doc.rejectionReason = `${signer.name}: ${reason || "No reason provided."}`;
  await doc.save();

  await logAudit(req, {
    documentId: doc._id,
    action: "DOCUMENT_REJECTED",
    performedBy: signer.email,
    metadata: { reason, signerOrder: signer.order },
  });

  res.json({ message: "Document rejected.", status: doc.status });
});

module.exports = router;
