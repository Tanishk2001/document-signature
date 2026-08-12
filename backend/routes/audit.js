// Day 10: Audit Trail
const express = require("express");
const AuditLog = require("../models/AuditLog");
const Document = require("../models/Document");
const requireAuth = require("../middleware/auth");

const router = express.Router();

// GET /api/audit/:docId  (protected, owner only)
router.get("/:docId", requireAuth, async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.docId, owner: req.user.id });
    if (!doc) return res.status(404).json({ message: "Document not found." });

    const logs = await AuditLog.find({ documentId: req.params.docId }).sort({ createdAt: -1 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch audit trail.", error: err.message });
  }
});

module.exports = router;
