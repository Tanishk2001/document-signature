// Completion certificate — Gap #2 toward Odoo Sign/DocuSign parity. A
// shareable proof-of-signing page, separate from the signed document
// itself: who signed, in what order, when, from what IP/user agent, plus
// a SHA-256 hash of the final signed PDF so anyone holding the certificate
// can verify the signed file hasn't been altered since completion.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");

/** SHA-256 hex digest of a file's bytes. */
function hashFile(filePath) {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

/**
 * Builds the completion certificate PDF and writes it to /signed alongside
 * the signed document itself.
 *
 * @param {object}   doc          the finalized Document (mongoose doc or plain object)
 * @param {Array}    signers      Signer records, in signing order, all status "signed"
 * @param {string}   signedFilePath absolute path to the finalized signed PDF
 * @param {string}   outFileName  file name to write under /signed
 * @returns {Promise<{ outPath: string, hash: string, certificateId: string }>}
 */
async function generateCertificate(doc, signers, signedFilePath, outFileName) {
  const hash = hashFile(signedFilePath);
  const certificateId = crypto.randomUUID();

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdfDoc.embedFont(StandardFonts.Courier);

  const page = pdfDoc.addPage([612, 792]); // US Letter
  const margin = 56;
  let y = 792 - margin;

  function text(str, { size = 11, f = font, color = rgb(0.15, 0.15, 0.18), gap = 16 } = {}) {
    page.drawText(str, { x: margin, y, size, font: f, color });
    y -= gap;
  }
  function rule() {
    page.drawLine({
      start: { x: margin, y },
      end: { x: 612 - margin, y },
      thickness: 0.75,
      color: rgb(0.85, 0.85, 0.87),
    });
    y -= 14;
  }

  text("Certificate of Completion", { size: 20, f: bold, gap: 26 });
  text("DocSign — digital signature audit certificate", { size: 10, color: rgb(0.45, 0.45, 0.5), gap: 24 });
  rule();

  text("Document", { size: 12, f: bold, gap: 18 });
  text(`Title: ${doc.originalName}`);
  text(`Envelope ID: ${doc._id}`);
  text(`Subject: ${doc.subject || "(none)"}`);
  text(`Status: ${doc.status}`);
  y -= 6;
  rule();

  text("Timeline", { size: 12, f: bold, gap: 18 });
  text(`Sent: ${doc.sentAt ? new Date(doc.sentAt).toLocaleString() : "—"}`);
  text(`Completed: ${new Date().toLocaleString()}`);
  y -= 6;
  rule();

  text("Signers", { size: 12, f: bold, gap: 18 });
  for (const s of signers) {
    text(`${s.order}. ${s.name} <${s.email}>`, { f: bold, gap: 14 });
    text(`Signed: ${s.signedAt ? new Date(s.signedAt).toLocaleString() : "—"}`, {
      size: 9,
      color: rgb(0.4, 0.4, 0.45),
      gap: 12,
    });
    text(`IP address: ${s.ipAddress || "unknown"}    User agent: ${(s.userAgent || "unknown").slice(0, 70)}`, {
      size: 9,
      color: rgb(0.4, 0.4, 0.45),
      gap: 18,
    });
  }
  y -= 6;
  rule();

  text("Document integrity", { size: 12, f: bold, gap: 18 });
  text("SHA-256 of the finalized signed PDF — anyone can recompute this hash to confirm", { size: 9, gap: 12 });
  text("the signed file has not been altered since completion.", { size: 9, gap: 16 });
  page.drawText(hash, { x: margin, y, size: 9, font: mono, color: rgb(0.1, 0.1, 0.1) });
  y -= 22;

  text(`Certificate ID: ${certificateId}`, { size: 9, color: rgb(0.45, 0.45, 0.5) });
  text(`Generated: ${new Date().toLocaleString()}`, { size: 9, color: rgb(0.45, 0.45, 0.5) });

  const signedDir = path.join(__dirname, "..", "signed");
  if (!fs.existsSync(signedDir)) fs.mkdirSync(signedDir, { recursive: true });
  const outPath = path.join(signedDir, outFileName);
  fs.writeFileSync(outPath, await pdfDoc.save());

  return { outPath, hash, certificateId };
}

module.exports = { generateCertificate, hashFile };
