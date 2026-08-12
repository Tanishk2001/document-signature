// Day 10: Audit Trail - reusable logger used across routes
const AuditLog = require("../models/AuditLog");

/**
 * Records an audit event. Call this from any route after a meaningful
 * action happens (upload, view, sign, reject, finalize...).
 */
async function logAudit(req, { documentId, action, performedBy, metadata = {} }) {
  try {
    const ipAddress =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "unknown";

    await AuditLog.create({
      documentId,
      action,
      performedBy: performedBy || "anonymous",
      ipAddress,
      userAgent: req.headers["user-agent"] || "unknown",
      metadata,
    });
  } catch (err) {
    // Auditing should never crash the main request
    console.error("Audit log failed:", err.message);
  }
}

module.exports = { logAudit };
