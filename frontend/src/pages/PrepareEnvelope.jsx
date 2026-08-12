// "Prepare Envelope" - Day 3 (upload) + Day 9 (recipient/message) combined
// into one page, styled after DocuSign's "Set Up Envelope" screen.
// Multi-signer update: supports multiple recipients with a signing order
// (reorder with the arrows) instead of a single recipient. The backend
// always enforces this order sequentially — recipient #2 is only emailed
// once #1 has signed.
import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api/axios";

function blankRecipient() {
  return { key: crypto.randomUUID(), name: "", email: "" };
}

export default function PrepareEnvelope() {
  const [file, setFile] = useState(null);
  const [recipients, setRecipients] = useState([blankRecipient()]);
  const [subject, setSubject] = useState("Complete with DocSign: ");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  function onFileChosen(f) {
    if (!f) return;
    if (f.type !== "application/pdf") {
      setError("Only PDF files are supported.");
      return;
    }
    setError("");
    setFile(f);
    setSubject(`Complete with DocSign: ${f.name}`);
  }

  function updateRecipient(key, patch) {
    setRecipients((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRecipient() {
    setRecipients((prev) => [...prev, blankRecipient()]);
  }

  function removeRecipient(key) {
    setRecipients((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  function moveRecipient(key, dir) {
    setRecipients((prev) => {
      const idx = prev.findIndex((r) => r.key === key);
      const swapWith = idx + dir;
      if (swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  }

  async function handleNext() {
    if (!file) return setError("Please add a document first.");
    const cleaned = recipients.map((r) => ({ ...r, name: r.name.trim(), email: r.email.trim() }));
    if (cleaned.some((r) => !r.email)) return setError("Every recipient needs an email address.");

    setSubmitting(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { data: doc } = await api.post("/docs/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      await api.patch(`/docs/${doc._id}/message`, { subject, message });

      // Create signers in order. POST /api/signers auto-assigns the next
      // order number, so posting them in array order is enough.
      for (const r of cleaned) {
        await api.post("/signers", { documentId: doc._id, name: r.name || r.email, email: r.email });
      }

      navigate(`/documents/${doc._id}`);
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/home" className="text-slate-400 hover:text-slate-600">✕</Link>
          <h1 className="text-lg font-semibold text-slate-800">Set Up Envelope</h1>
        </div>
        <button onClick={handleNext} disabled={submitting} className="btn-primary">
          {submitting ? "Preparing..." : "Next: Add Fields"}
        </button>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}

      <div className="card mb-6">
        <label
          htmlFor="prepare-file-input"
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 p-10 text-center hover:border-brand-500"
        >
          <span className="mb-2 text-2xl">⬆️</span>
          <span className="text-slate-600">
            {file ? file.name : "Drag a document here or"}
          </span>
          {!file && <span className="mt-3 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white">Upload</span>}
          <input
            id="prepare-file-input"
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => onFileChosen(e.target.files[0])}
          />
        </label>
      </div>

      <div className="card mb-6">
        <h2 className="mb-1 font-semibold text-slate-800">Add recipients</h2>
        <p className="mb-4 text-xs text-slate-400">
          Recipients sign in the order below — #2 only gets their link once #1 signs.
        </p>

        <div className="space-y-2">
          {recipients.map((r, i) => (
            <div key={r.key} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                {i + 1}
              </span>
              <input
                className="input flex-1"
                placeholder="Name"
                value={r.name}
                onChange={(e) => updateRecipient(r.key, { name: e.target.value })}
              />
              <input
                type="email"
                className="input flex-1"
                placeholder="Email *"
                value={r.email}
                onChange={(e) => updateRecipient(r.key, { email: e.target.value })}
              />
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => moveRecipient(r.key, -1)}
                  disabled={i === 0}
                  className="text-xs text-slate-400 hover:text-brand-600 disabled:opacity-30"
                  title="Move earlier"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => moveRecipient(r.key, 1)}
                  disabled={i === recipients.length - 1}
                  className="text-xs text-slate-400 hover:text-brand-600 disabled:opacity-30"
                  title="Move later"
                >
                  ▼
                </button>
              </div>
              <button
                type="button"
                onClick={() => removeRecipient(r.key)}
                disabled={recipients.length === 1}
                className="px-1 text-slate-400 hover:text-red-500 disabled:opacity-30"
                title="Remove recipient"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <button type="button" onClick={addRecipient} className="mt-3 text-sm font-medium text-brand-600 hover:underline">
          + Add another recipient
        </button>
      </div>

      <div className="card">
        <h2 className="mb-4 font-semibold text-slate-800">Add message</h2>
        <div className="mb-4">
          <label className="mb-1 block text-sm font-medium text-slate-600">Subject *</label>
          <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={100} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-600">Message</label>
          <textarea
            className="input"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Enter Message"
            maxLength={10000}
          />
        </div>
      </div>
    </div>
  );
}
