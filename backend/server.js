// Day 1: Project Setup & Repo Initialization - Express server entry point
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const authRoutes = require("./routes/auth");
const docsRoutes = require("./routes/docs");
const signatureRoutes = require("./routes/signatures");
const signerRoutes = require("./routes/signers");
const auditRoutes = require("./routes/audit");
const templateRoutes = require("./routes/templates");
const { startReminderScheduler } = require("./utils/reminderScheduler");

const app = express();

// In production, only the deployed frontend's origin may call this API.
// Locally (no CLIENT_URL set beyond the default), this still allows the
// Vite dev server. Set CLIENT_URL to your real frontend URL before deploying.
const allowedOrigin = process.env.CLIENT_URL || "http://localhost:5173";
app.use(
  cors({
    origin: allowedOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

app.use("/api/auth", authRoutes);
app.use("/api/docs", docsRoutes);
app.use("/api/signatures", signatureRoutes);
app.use("/api/signers", signerRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/templates", templateRoutes);

// Central error handler (catches multer errors, etc.)
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Server error." });
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  startReminderScheduler();
});
