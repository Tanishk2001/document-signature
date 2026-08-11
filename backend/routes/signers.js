// Signer CRUD — managing an envelope's recipients and their signing order.
// Only the document owner can touch these, and only before the envelope has
// been sent (doc.sentAt), same rule the field editor already uses.
const express = require("express");
const Signer = require("../models/Signer");
const Signature = require("../models/Signature");
const Document = require("../models/Document");
const requireAuth = require("../middleware/auth");

const router = express.Router();

async function ownedDoc(documentId, ownerId) {
  return Document.findOne({ _id: documentId, owner: ownerId });
}

// GET /api/signers/:documentId  (protected) - list recipients in order
router.get("/:documentId", requireAuth, async (req, res) => {
  try {
    const doc = await ownedDoc(req.params.documentId, req.user.id);
    if (!doc) return res.status(404).json({ message: "Document not found." });

    const signers = await Signer.find({ documentId: doc._id }).sort({ order: 1 });
    res.json(signers);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch signers.", error: err.message });
  }
});

// POST /api/signers  (protected) - add a recipient to the end of the order
// body: { documentId, name, email }
router.post("/", requireAuth, async (req, res) => {
  try {
    const { documentId, name, email } = req.body;
    if (!documentId || !name || !email) {
      return res.status(400).json({ message: "documentId, name and email are required." });
    }

    const doc = await ownedDoc(documentId, req.user.id);
    if (!doc) return res.status(404).json({ message: "Document not found." });
    if (doc.sentAt) return res.status(400).json({ message: "Can't edit recipients after the envelope is sent." });

    const count = await Signer.countDocuments({ documentId });
    const signer = await Signer.create({ documentId, name, email, order: count + 1 });

    res.status(201).json(signer);
  } catch (err) {
    res.status(500).json({ message: "Failed to add signer.", error: err.message });
  }
});

// PATCH /api/signers/:id  (protected) - edit a recipient's name/email
router.patch("/:id", requireAuth, async (req, res) => {
  try {
    const signer = await Signer.findById(req.params.id);
    if (!signer) return res.status(404).json({ message: "Signer not found." });

    const doc = await ownedDoc(signer.documentId, req.user.id);
    if (!doc) return res.status(403).json({ message: "Not authorized." });
    if (doc.sentAt) return res.status(400).json({ message: "Can't edit recipients after the envelope is sent." });

    const { name, email } = req.body;
    if (name != null) signer.name = name;
    if (email != null) signer.email = email;
    await signer.save();

    res.json(signer);
  } catch (err) {
    res.status(500).json({ message: "Failed to update signer.", error: err.message });
  }
});

// DELETE /api/signers/:id  (protected) - remove a recipient and renumber
// the remaining ones so the order stays contiguous (1..N)
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const signer = await Signer.findById(req.params.id);
    if (!signer) return res.status(404).json({ message: "Signer not found." });

    const doc = await ownedDoc(signer.documentId, req.user.id);
    if (!doc) return res.status(403).json({ message: "Not authorized." });
    if (doc.sentAt) return res.status(400).json({ message: "Can't edit recipients after the envelope is sent." });

    await Signature.deleteMany({ signerId: signer._id });
    await Signer.deleteOne({ _id: signer._id });

    const remaining = await Signer.find({ documentId: signer.documentId }).sort({ order: 1 });
    await Promise.all(remaining.map((s, idx) => Signer.updateOne({ _id: s._id }, { order: idx + 1 })));

    res.json({ message: "Signer removed." });
  } catch (err) {
    res.status(500).json({ message: "Failed to remove signer.", error: err.message });
  }
});

// PATCH /api/signers/reorder/:documentId  (protected)
// body: { orderedIds: [signerId, signerId, ...] } — full new order, index+1 = order
router.patch("/reorder/:documentId", requireAuth, async (req, res) => {
  try {
    const doc = await ownedDoc(req.params.documentId, req.user.id);
    if (!doc) return res.status(404).json({ message: "Document not found." });
    if (doc.sentAt) return res.status(400).json({ message: "Can't reorder recipients after the envelope is sent." });

    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ message: "orderedIds array is required." });
    }

    await Promise.all(
      orderedIds.map((id, idx) => Signer.updateOne({ _id: id, documentId: doc._id }, { order: idx + 1 }))
    );

    const signers = await Signer.find({ documentId: doc._id }).sort({ order: 1 });
    res.json(signers);
  } catch (err) {
    res.status(500).json({ message: "Failed to reorder signers.", error: err.message });
  }
});

module.exports = router;
