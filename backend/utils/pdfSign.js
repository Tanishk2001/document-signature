// Day 8: Generate Final Signed PDF using pdf-lib
const fs = require("fs");
const path = require("path");
const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");

/**
 * Embeds all provided signatures into the source PDF and writes the
 * result to /signed. Signatures store x/y as PERCENTAGES of the page
 * so they render correctly regardless of the page's actual size.
 *
 * @param {string} sourcePath  absolute path to the original uploaded PDF
 * @param {Array}  signatures  array of Signature documents (type/value/x/y/page)
 * @param {string} outFileName file name to write under /signed
 * @returns {Promise<string>} absolute path of the signed PDF
 */
async function embedSignatures(sourcePath, signatures, outFileName) {
  const existingBytes = fs.readFileSync(sourcePath);
  const pdfDoc = await PDFDocument.load(existingBytes);
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const pages = pdfDoc.getPages();

  for (const sig of signatures) {
    const pageIndex = Math.min(Math.max(sig.page - 1, 0), pages.length - 1);
    const page = pages[pageIndex];
    const { width, height } = page.getSize();

    // Convert percentage coordinates -> absolute PDF points.
    // Note: PDF y-origin is bottom-left, browser y-origin is top-left,
    // so we flip the y axis here.
    const absX = (sig.x / 100) * width;
    const absY = height - (sig.y / 100) * height;

    if (sig.type === "image" && sig.value.startsWith("data:image")) {
      const base64 = sig.value.split(",")[1];
      const imgBytes = Buffer.from(base64, "base64");
      const isPng = sig.value.includes("image/png");
      const img = isPng ? await pdfDoc.embedPng(imgBytes) : await pdfDoc.embedJpg(imgBytes);
      const imgDims = img.scale(0.35);
      page.drawImage(img, {
        x: absX,
        y: absY - imgDims.height,
        width: imgDims.width,
        height: imgDims.height,
      });
    } else if (sig.fieldType === "checkbox") {
      const checked = sig.value === "true" || sig.value === true;
      page.drawText(checked ? "\u2611" : "\u2610", {
        x: absX,
        y: absY - 14,
        size: 16,
        color: rgb(0.05, 0.05, 0.4),
      });
    } else {
      // Typed field (signature, initial, name, date, text, etc.), rendered
      // in a cursive-style font for signature/initial, otherwise plain.
      const useScriptFont = sig.fieldType === "signature" || sig.fieldType === "initial";
      page.drawText(sig.value, {
        x: absX,
        y: absY - 14,
        size: useScriptFont ? 18 : 12,
        font,
        color: rgb(0.05, 0.05, 0.4),
      });
    }

    // Small timestamp caption under the signature for traceability
    page.drawText(`Signed: ${new Date(sig.signedAt || Date.now()).toLocaleString()}`, {
      x: absX,
      y: absY - 28,
      size: 7,
      color: rgb(0.4, 0.4, 0.4),
    });
  }

  const signedDir = path.join(__dirname, "..", "signed");
  if (!fs.existsSync(signedDir)) fs.mkdirSync(signedDir, { recursive: true });

  const outPath = path.join(signedDir, outFileName);
  const finalBytes = await pdfDoc.save();
  fs.writeFileSync(outPath, finalBytes);

  return outPath;
}

module.exports = { embedSignatures };
