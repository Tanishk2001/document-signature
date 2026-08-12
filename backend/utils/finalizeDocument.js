// Shared finalize logic: embeds every signed field into a real PDF and
// generates the completion certificate. Used by POST /api/signatures/finalize
// (manual re-run) AND automatically the instant the last signer submits
// (routes/signatures.js public sign route) — Odoo Sign/DocuSign show the
// "It's signed!" + Download moment immediately, not after a separate owner
// step, so finalizing has to happen right when signing completes.
const path = require("path");
const Signature = require("../models/Signature");
const Signer = require("../models/Signer");
const { embedSignatures } = require("./pdfSign");
const { generateCertificate } = require("./certificate");

/**
 * @param {import("mongoose").Document} doc  a Document whose status is already "Signed"
 * @returns {Promise<{ signedFilePath: string, certificateFilePath: string, hash: string }>}
 */
async function finalizeDocument(doc) {
  const signatures = await Signature.find({ documentId: doc._id, status: "signed" });
  const sourcePath = path.join(__dirname, "..", "uploads", doc.filePath);
  const outFileName = `signed-${doc._id}.pdf`;

  const outPath = await embedSignatures(sourcePath, signatures, outFileName);
  doc.signedFilePath = outFileName;

  const signers = await Signer.find({ documentId: doc._id }).sort({ order: 1 });
  const certFileName = `certificate-${doc._id}.pdf`;
  const { hash } = await generateCertificate(doc, signers, outPath, certFileName);
  doc.certificateFilePath = certFileName;
  doc.signedFileHash = hash;

  await doc.save();

  return { signedFilePath: outFileName, certificateFilePath: certFileName, hash };
}

module.exports = { finalizeDocument };
