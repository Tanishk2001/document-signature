// Day 9: Public tokenized signing page (no login required)
// Day 11: Accept / Reject with reason
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Document as PDFDocument, Page as PDFPage, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import api from "../api/axios";
import SignaturePad from "../components/SignaturePad";

pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

// Field types that open the Draw/Type/Upload capture modal instead of a
// plain text input — mirrors Odoo Sign / DocuSign's signature adoption flow.
const IMAGE_FIELD_TYPES = ["signature", "initial"];

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// Placeholder + input behavior per DocuSign-style field type
const FIELD_META = {
  signature: { placeholder: "Type your name to sign", italic: true },
  initial: { placeholder: "Your initials", italic: true },
  stamp: { placeholder: "Stamp text", italic: true },
  date: { placeholder: "MM/DD/YYYY", isDate: true },
  name: { placeholder: "Full name" },
  firstName: { placeholder: "First name" },
  lastName: { placeholder: "Last name" },
  email: { placeholder: "Email address", isEmail: true },
  company: { placeholder: "Company" },
  title: { placeholder: "Title" },
  text: { placeholder: "Text" },
  checkbox: { isCheckbox: true },
};

export default function SignDocument() {
  const { token } = useParams();
  const [doc, setDoc] = useState(null);
  const [fields, setFields] = useState([]);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [activeCaptureField, setActiveCaptureField] = useState(null); // field object or null
  const [waitingOn, setWaitingOn] = useState(null); // set when it's not this signer's turn yet

  useEffect(() => {
    load();
  }, [token]);

  async function load() {
    try {
      const { data } = await api.get(`/docs/sign/${token}`);
      setDoc(data);
      const sigRes = await api.get(`/signatures/public/${token}`);
      setFields(
        sigRes.data.map((f) => ({
          ...f,
          typedValue:
            f.fieldType === "date"
              ? new Date().toLocaleDateString()
              : f.fieldType === "checkbox"
              ? "false"
              : "",
          valueType: "text",
        }))
      );
    } catch (err) {
      if (err.response?.status === 409) {
        setWaitingOn(err.response.data.waitingOn || "an earlier signer");
      } else {
        setError(err.response?.data?.message || "Invalid link.");
      }
    }
  }

  function updateField(id, value, valueType = "text") {
    setFields((prev) => prev.map((f) => (f._id === id ? { ...f, typedValue: value, valueType } : f)));
  }

  async function handleSign() {
    const unfilled = fields.some((f) => !f.typedValue.trim());
    if (unfilled) return setError("Please fill in every signature field.");

    try {
      await api.post(`/signatures/public/${token}/sign`, {
        signatures: fields.map((f) => ({ id: f._id, value: f.typedValue, type: f.valueType || "text" })),
      });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || "Signing failed.");
    }
  }

  async function handleReject() {
    try {
      await api.post(`/docs/sign/${token}/reject`, { reason: rejectReason });
      setDoc((d) => ({ ...d, status: "Rejected" }));
    } catch (err) {
      setError(err.response?.data?.message || "Reject failed.");
    }
  }

  if (waitingOn) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <div className="card">
          <h1 className="mb-2 text-2xl font-bold text-amber-600">⏳ Not your turn yet</h1>
          <p className="text-slate-600">
            This document is waiting on <strong>{waitingOn}</strong> to sign first. You'll get an email as
            soon as it's your turn.
          </p>
        </div>
      </div>
    );
  }
  if (error && !doc) return <p className="p-8 text-center text-red-500">{error}</p>;
  if (!doc) return <p className="p-8 text-center text-slate-500">Loading...</p>;

  if (doc.status === "Signed" || done) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <div className="card">
          <h1 className="mb-2 text-2xl font-bold text-emerald-600">✅ Document signed</h1>
          <p className="text-slate-600">Thanks — the sender has been notified.</p>
        </div>
      </div>
    );
  }

  if (doc.status === "Rejected") {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <div className="card">
          <h1 className="mb-2 text-2xl font-bold text-red-600">Document rejected</h1>
          <p className="text-slate-600">You've declined to sign this document.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-1 text-xl font-bold text-slate-800">{doc.originalName}</h1>
      <p className="mb-6 text-sm text-slate-500">Please review and sign below.</p>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}

      <div className="card mb-6 relative inline-block">
        <PDFDocument file={`${API_BASE}/docs/sign/${token}/file`}>
          <PDFPage pageNumber={1} width={600} />
        </PDFDocument>
        {fields
          .filter((f) => f.page === 1)
          .map((f) => {
            const meta = FIELD_META[f.fieldType] || FIELD_META.text;
            const isImageField = IMAGE_FIELD_TYPES.includes(f.fieldType);
            return (
              <div
                key={f._id}
                className="absolute rounded border-2 border-dashed border-brand-500 bg-white/90 p-1"
                style={{ left: `${f.x}%`, top: `${f.y}%` }}
              >
                {isImageField ? (
                  f.typedValue ? (
                    <button
                      type="button"
                      onClick={() => setActiveCaptureField(f)}
                      className="block h-12 w-40 rounded border border-slate-200 bg-white p-0.5"
                    >
                      <img src={f.typedValue} alt={f.fieldType} className="h-full w-full object-contain" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveCaptureField(f)}
                      className="flex h-12 w-40 items-center justify-center rounded border border-brand-300 bg-brand-50 text-sm font-medium text-brand-600 hover:bg-brand-100"
                    >
                      ✍️ Click to {f.fieldType === "initial" ? "initial" : "sign"}
                    </button>
                  )
                ) : meta.isCheckbox ? (
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={f.typedValue === "true"}
                    onChange={(e) => updateField(f._id, e.target.checked ? "true" : "false")}
                  />
                ) : (
                  <input
                    placeholder={meta.placeholder}
                    type={meta.isEmail ? "email" : "text"}
                    className={`input w-48 text-sm ${meta.italic ? "italic" : ""}`}
                    value={f.typedValue}
                    onChange={(e) => updateField(f._id, e.target.value)}
                  />
                )}
              </div>
            );
          })}
      </div>

      {!showReject ? (
        <div className="flex gap-3">
          <button onClick={handleSign} className="btn-primary">Sign & submit</button>
          <button onClick={() => setShowReject(true)} className="btn-danger">Reject</button>
        </div>
      ) : (
        <div className="card max-w-md">
          <label className="mb-1 block text-sm font-medium text-slate-600">Reason for rejecting</label>
          <textarea
            className="input mb-3"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex gap-2">
            <button onClick={handleReject} className="btn-danger">Confirm reject</button>
            <button onClick={() => setShowReject(false)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}

      {activeCaptureField && (
        <SignaturePad
          label={activeCaptureField.fieldType === "initial" ? "Initials" : "Signature"}
          initialName={doc.signerName || ""}
          onClose={() => setActiveCaptureField(null)}
          onSave={(dataUrl) => {
            updateField(activeCaptureField._id, dataUrl, "image");
            setActiveCaptureField(null);
          }}
        />
      )}
    </div>
  );
}
