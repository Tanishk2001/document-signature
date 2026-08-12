// Public tokenized signing page (no login required). Guided step-through
// flow, same pattern as Odoo Sign / DocuSign: a floating tag points at the
// next thing to fill ("CLICK TO START" for the very first field, "NEXT"
// after that), auto-advances as each field is completed, and ends with a
// "Validate & Send Completed Document" action and an "It's signed!"
// confirmation modal with a real download link -- not a full-page swap, so
// signing feels like one continuous guided flow.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Document as PDFDocument, Page as PDFPage, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import api from "../api/axios";
import SignaturePad from "../components/SignaturePad";

pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

const IMAGE_FIELD_TYPES = ["signature", "initial"];
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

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
  const [rejectReason, setRejectReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [activeCaptureField, setActiveCaptureField] = useState(null);
  const [waitingOn, setWaitingOn] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [completion, setCompletion] = useState(null); // { allSigned, signedFileReady } once signed

  const fieldRefs = useRef({});
  const pageBoxRef = useRef(null);

  useEffect(() => {
    load();
  }, [token]);

  async function load() {
    try {
      const { data } = await api.get(`/docs/sign/${token}`);
      setDoc(data);
      const sigRes = await api.get(`/signatures/public/${token}`);
      setFields(
        sigRes.data
          .map((f) => ({
            ...f,
            typedValue:
              f.fieldType === "date"
                ? new Date().toLocaleDateString()
                : f.fieldType === "checkbox"
                ? "false"
                : "",
            valueType: "text",
          }))
          // Reading order: top of the page first, so the guided tour moves
          // down the document the way a person naturally reads it.
          .sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x)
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

  // A checkbox is never "required" to advance the tour -- every other
  // field type needs a non-empty value.
  function isFilled(f) {
    return f.fieldType === "checkbox" || !!f.typedValue?.trim();
  }

  const firstUnfilled = useMemo(() => fields.find((f) => !isFilled(f)) || null, [fields]);
  const allFilled = fields.length > 0 && !firstUnfilled;
  const isVeryFirstField = firstUnfilled && fields[0]?._id === firstUnfilled._id;

  // Keep the guided tour in view as it advances.
  useEffect(() => {
    if (!firstUnfilled) return;
    const el = fieldRefs.current[firstUnfilled._id];
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [firstUnfilled?._id]);

  function goToField(f) {
    if (IMAGE_FIELD_TYPES.includes(f.fieldType)) {
      setActiveCaptureField(f);
    } else if (f.fieldType !== "checkbox") {
      fieldRefs.current[f._id]?.focus();
    }
  }

  async function handleSign() {
    const unfilled = fields.some((f) => !isFilled(f));
    if (unfilled) return setError("Please fill in every field.");

    setSubmitting(true);
    setError("");
    try {
      const { data } = await api.post(`/signatures/public/${token}/sign`, {
        signatures: fields.map((f) => ({ id: f._id, value: f.typedValue, type: f.valueType || "text" })),
      });
      setCompletion({ allSigned: data.allSigned, signedFileReady: data.signedFileReady });
    } catch (err) {
      setError(err.response?.data?.message || "Signing failed.");
    } finally {
      setSubmitting(false);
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
          <h1 className="mb-2 text-2xl font-bold text-amber-600">Not your turn yet</h1>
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

  // Returning to an already-completed link later (page reload after signing).
  if (doc.status === "Signed" && !completion) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <div className="card">
          <h1 className="mb-2 text-2xl font-bold text-emerald-600">Document signed</h1>
          <p className="mb-4 text-slate-600">Thanks -- the sender has been notified.</p>
          {doc.signedFileReady && (
            <a href={`${API_BASE}/docs/sign/${token}/signed-file`} className="btn-primary inline-block">
              Download
            </a>
          )}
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
      <div className="mb-1 flex items-start justify-between">
        <h1 className="text-xl font-bold text-slate-800">{doc.originalName}</h1>
        {!showReject && (
          <button onClick={() => setShowReject(true)} className="text-xs font-medium text-slate-400 hover:text-red-500">
            I can't sign this
          </button>
        )}
      </div>
      <p className="mb-6 text-sm text-slate-500">Follow the guide below to fill in and sign.</p>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}

      {showReject && (
        <div className="card mb-6 max-w-md">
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

      <div className="card relative mb-24 inline-block" ref={pageBoxRef}>
        <PDFDocument file={`${API_BASE}/docs/sign/${token}/file`}>
          <PDFPage pageNumber={1} width={600} />
        </PDFDocument>

        {fields
          .filter((f) => f.page === 1)
          .map((f) => {
            const meta = FIELD_META[f.fieldType] || FIELD_META.text;
            const isImageField = IMAGE_FIELD_TYPES.includes(f.fieldType);
            const isCurrent = firstUnfilled?._id === f._id;
            return (
              <div
                key={f._id}
                className="absolute z-20"
                style={{ left: `${f.x}%`, top: `${f.y}%` }}
              >
                {/* Guided-tour tag: points at whichever field is next. */}
                {isCurrent && (
                  <div className="pointer-events-none absolute -left-2 -top-9 z-30 flex -translate-x-full items-center">
                    <span className="whitespace-nowrap rounded-md bg-brand-900 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-lg">
                      {isVeryFirstField ? "Click to start" : "Next"}
                    </span>
                    <span className="h-0 w-0 border-y-[6px] border-l-[8px] border-y-transparent border-l-brand-900" />
                  </div>
                )}

                <div
                  className={`rounded border-2 bg-white/90 p-1 ${
                    isCurrent ? "border-brand-500 ring-2 ring-brand-300" : "border-dashed border-brand-300"
                  }`}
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
                        onClick={() => goToField(f)}
                        className="flex h-12 w-40 items-center justify-center rounded border border-brand-300 bg-brand-50 text-sm font-medium text-brand-600 hover:bg-brand-100"
                      >
                        Click to {f.fieldType === "initial" ? "initial" : "sign"}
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
                      ref={(el) => (fieldRefs.current[f._id] = el)}
                      placeholder={meta.placeholder}
                      type={meta.isEmail ? "email" : "text"}
                      className={`input w-48 text-sm ${meta.italic ? "italic" : ""}`}
                      value={f.typedValue}
                      onChange={(e) => updateField(f._id, e.target.value)}
                      onFocus={() => goToField(f)}
                    />
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* Bottom guided-tour action: "Send it" once every field is filled. */}
      {allFilled && (
        <div className="fixed bottom-6 left-1/2 z-20 -translate-x-1/2">
          <button
            onClick={handleSign}
            disabled={submitting}
            className="flex items-center gap-2 rounded-full bg-brand-600 px-6 py-3 text-sm font-bold uppercase tracking-wide text-white shadow-xl hover:bg-brand-700 disabled:opacity-60"
          >
            {submitting ? "Sending..." : "Validate & sign completed document"}
          </button>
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

      {/* Completion modal -- dims the page behind it instead of replacing
          it, so the just-signed document stays visible, same as Odoo Sign. */}
      {completion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-xl">
            <h2 className="mb-2 text-lg font-bold text-slate-800">
              It's signed! <span className="text-emerald-500">✓</span>
            </h2>
            <p className="mb-5 text-sm text-slate-500">
              {completion.allSigned
                ? "You will get the signed document by email."
                : "Thanks -- we've notified the next signer. You'll get the final signed document by email once everyone's done."}
            </p>
            {completion.signedFileReady && (
              <a href={`${API_BASE}/docs/sign/${token}/signed-file`} className="btn-primary inline-block">
                Download
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
