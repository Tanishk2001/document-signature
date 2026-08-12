// Central storage paths. In local dev these default to folders inside
// /backend. In production (Render, Railway, etc.) set STORAGE_DIR to your
// persistent disk's mount point — e.g. STORAGE_DIR=/var/data — so uploaded
// PDFs, signed PDFs, certificates, and templates survive every redeploy
// instead of living on the container's ephemeral filesystem.
const path = require("path");
const fs = require("fs");

const baseDir = process.env.STORAGE_DIR ? path.resolve(process.env.STORAGE_DIR) : path.join(__dirname, "..");

const uploadDir = path.join(baseDir, "uploads");
const signedDir = path.join(baseDir, "signed");
const templateDir = path.join(baseDir, "templates");

for (const dir of [uploadDir, signedDir, templateDir]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

module.exports = { uploadDir, signedDir, templateDir };
