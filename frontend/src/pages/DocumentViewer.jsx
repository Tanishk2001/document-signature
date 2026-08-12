// Day 4: react-pdf preview
// Day 5/6: place & drag signature fields (now a full field-type palette, DocuSign-style)
// Day 8: finalize (embed signature into real PDF)
// Day 9: "Finish" sends the tokenized signer link
// Multi-signer update: fields are now assigned to a specific recipient —
// pick the active recipient chip, then place fields for them (color-coded,
// same pattern DocuSign/Odoo Sign use for multi-party envelopes).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Document as PDFDocument, Page as PDFPage, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import api from "../api/axios";

pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// react-pdf's <Document> fetches the PDF itself and doesn't go through our
// axios instance, so it never attaches the JWT. The owner-only file route
// requires auth, so we have to hand react-pdf the Authorization header
// directly via this object form of the `file` prop.
function authedFileSource(url) {
  const token = localStorage.getItem("accessToken");
  return { url, httpHeaders: token ? { Authorization: `Bearer ${token}` } : undefined };
}

// Field palette, grouped the way DocuSign groups theirs
const FIELD_GROUPS = [
  {
    items: [
      { type: "signature", label: "Signature", icon: "✏️" },
      { type: "initial", label: "Initial", icon: "🆔" },
      { type: "stamp", label: "Stamp", icon: "👤" },
      { type: "date", label: "Date Signed", icon: "📅" },
    ],
  },
  {
    items: [
      { type: "name", label: "Name", icon: "👤" },
      { type: "firstName", label: "First Name", icon: "👤" },
      { type: "lastName", label: "Last Name", icon: "👤" },
      { type: "email", label: "Email Address", icon: "✉️" },
      { type: "company", label: "Company", icon: "🏢" },
      { type: "title", label: "Title", icon: "💼" },
    ],
  },
  {
    items: [
      { type: "text", label: "Text", icon: "T" },
      { type: "checkbox", label: "Checkbox", icon: "☑" },
    ],
  },
];

const FIELD_ICON = Object.fromEntries(FIELD_GROUPS.flatMap((g) => g.items).map((i) => [i.type, i.icon]));
const FIELD_LABEL = Object.fromEntries(FIELD_GROUPS.flatMap((g) => g.items).map((i) => [i.type, i.label]));

// Per-recipient color coding — cycles if there are more than 5 signers.
const SIGNER_COLORS = [
  { border: "border-brand-500", bg: "bg-brand-50", text: "text-brand-700", dot: "bg-brand-500" },
  { border: "border-emerald-500", bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
  { border: "border-amber-500", bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
  { border: "border-sky-500", bg: "bg-sky-50", text: "text-sky-700", dot: "bg-sky-500" },
  { border: "border-rose-500", bg: "bg-rose-50", text: "text-rose-700", dot: "bg-rose-500" },
];

export default function DocumentViewer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [fields, setFields] = useState([]);
  const [signers, setSigners] = useState([]);
  const [activeSignerId, setActiveSignerId] = useState(null);
  const [selectedType, setSelectedType] = useState("signature");
  const [finishing, setFinishing] = useState(false);
  const [reminding, setReminding] = useState(false);
  const pageRef = useRef(null);
  const pdfSource = useMemo(() => authedFileSource(`${API_BASE}/docs/${id}/file`), [id]);

  useEffect(() => {
    load();
  }, [id]);

  async function load() {
    const { data } = await api.get(`/docs/${id}`);
    setDoc(data);
    const [sigRes, signersRes] = await Promise.all([
      api.get(`/signatures/${id}`),
      api.get(`/signers/${id}`),
    ]);
    setFields(sigRes.data);
    setSigners(signersRes.data);
    setActiveSignerId((prev) => prev || signersRes.data[0]?._id || null);
  }

  const isPreparing = doc && !doc.sentAt;
  const colorForSigner = (signerId) => {
    const idx = signers.findIndex((s) => s._id === signerId);
    return SIGNER_COLORS[idx % SIGNER_COLORS.length] || SIGNER_COLORS[0];
  };

  // Click the page to drop the currently-selected field type, assigned to
  // the currently-active recipient, at that position.
  async function handlePageClick(e) {
    if (!isPreparing || !pageRef.current) return;
    if (!activeSignerId) return alert("Add a recipient first (go back to Set Up Envelope).");
    const rect = pageRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    const { data: newField } = await api.post("/signatures", {
      documentId: id,
      signerId: activeSignerId,
      x: xPct,
      y: yPct,
      page: 1,
      fieldType: selectedType,
    });
    setFields((prev) => [...prev, newField]);
  }

  // Mouse-based drag (more reliable than native HTML5 drag-and-drop, which
  // is finicky across browsers for absolute-positioned overlay elements).
  // mousedown starts tracking; mousemove updates position live; mouseup
  // saves. A mousedown with no movement is treated as a plain click, so it
  // doesn't fire a wasted save.
  function startFieldDrag(fieldId, downEvent) {
    downEvent.preventDefault();
    downEvent.stopPropagation();
    let moved = false;

    function onMove(e) {
      if (!pageRef.current) return;
      const rect = pageRef.current.getBoundingClientRect();
      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      const yPct = ((e.clientY - rect.top) / rect.height) * 100;
      moved = true;
      setFields((prev) => prev.map((f) => (f._id === fieldId ? { ...f, x: xPct, y: yPct } : f)));
    }

    async function onUp(e) {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (!moved || !pageRef.current) return;
      const rect = pageRef.current.getBoundingClientRect();
      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      const yPct = ((e.clientY - rect.top) / rect.height) * 100;
      try {
        await api.patch(`/signatures/${fieldId}`, { x: xPct, y: yPct });
      } catch (err) {
        console.error("Failed to save new position, reloading fields.", err);
        load();
      }
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  async function removeField(fieldId, e) {
    e.stopPropagation();
    setFields((prev) => prev.filter((f) => f._id !== fieldId));
    try {
      await api.delete(`/signatures/${fieldId}`);
    } catch (err) {
      console.error("Failed to delete field, reloading fields.", err);
      alert(err.response?.data?.message || "Failed to remove field.");
      load();
    }
  }

  async function handleFinish() {
    if (signers.length === 0) {
      return alert("Add at least one recipient before sending (go back to Set Up Envelope).");
    }
    if (fields.length === 0) {
      if (!confirm("You haven't placed any fields yet. Send anyway?")) return;
    }
    setFinishing(true);
    try {
      await api.post(`/docs/${id}/send`);
      navigate("/inbox");
    } catch (err) {
      alert(err.response?.data?.message || "Failed to send envelope.");
    } finally {
      setFinishing(false);
    }
  }

  async function handleFinalize() {
    try {
      await api.post("/signatures/finalize", { documentId: id });
      load();
    } catch (err) {
      alert(err.response?.data?.message || "Finalize failed.");
    }
  }

  async function handleRemind() {
    setReminding(true);
    try {
      const { data } = await api.post(`/docs/${id}/remind`);
      alert(data.message);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to send reminder.");
    } finally {
      setReminding(false);
    }
  }

  if (!doc) return <p className="p-8 text-slate-500">Loading document...</p>;

  // --- PREPARING MODE: full field-palette editor, DocuSign "Prepare" screen ---
  if (isPreparing) {
    return (
      <div className="flex h-[calc(100vh-56px)] flex-col">
        <div className="flex items-center justify-between bg-brand-900 px-4 py-3 text-white">
          <p className="text-sm">Pick a recipient, pick a field, then click the document to place it</p>
          <button
            onClick={handleFinish}
            disabled={finishing}
            className="rounded-lg bg-white px-4 py-1.5 text-sm font-semibold text-brand-900 hover:bg-slate-100"
          >
            {finishing ? "Sending..." : "Finish"}
          </button>
        </div>

        {signers.length > 1 && (
          <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Placing fields for:</span>
            {signers.map((s, i) => {
              const c = SIGNER_COLORS[i % SIGNER_COLORS.length];
              return (
                <button
                  key={s._id}
                  onClick={() => setActiveSignerId(s._id)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                    activeSignerId === s._id ? `${c.border} ${c.bg} ${c.text}` : "border-slate-200 text-slate-500"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                  {i + 1}. {s.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-1 overflow-hidden">
          {/* Field palette */}
          <aside className="w-56 shrink-0 overflow-y-auto border-r border-slate-200 bg-white p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Fields</p>
            {FIELD_GROUPS.map((group, gi) => (
              <div key={gi} className="mb-4 space-y-1 border-b border-slate-100 pb-4 last:border-0">
                {group.items.map((item) => (
                  <button
                    key={item.type}
                    onClick={() => setSelectedType(item.type)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${
                      selectedType === item.type
                        ? "bg-brand-50 font-medium text-brand-700 ring-1 ring-brand-200"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span>{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
            <p className="text-xs text-slate-400">
              Click a field above, then click on the document to place it.
            </p>
          </aside>

          {/* Document canvas */}
          <div className="flex-1 overflow-auto bg-slate-100 p-8">
            <div className="relative mx-auto inline-block bg-white shadow" ref={pageRef}>
              <PDFDocument file={pdfSource}>
                <PDFPage pageNumber={1} width={700} onClick={handlePageClick} />
              </PDFDocument>

              {fields
                .filter((f) => f.page === 1)
                .map((f) => {
                  const c = colorForSigner(f.signerId);
                  return (
                    <div
                      key={f._id}
                      onMouseDown={(e) => startFieldDrag(f._id, e)}
                      className={`group absolute z-20 cursor-move select-none rounded border-2 ${c.border} ${c.bg} px-2 py-1 text-xs font-medium ${c.text}`}
                      style={{ left: `${f.x}%`, top: `${f.y}%`, transform: "translate(-2px,-2px)" }}
                    >
                      {FIELD_ICON[f.fieldType] || "✏️"} {FIELD_LABEL[f.fieldType] || "Field"}
                      <button
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => removeField(f._id, e)}
                        className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-red-500 text-[10px] leading-none text-white shadow hover:bg-red-600"
                        title="Remove field"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- SENT / REVIEW MODE: read-only preview + status + audit ---
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">{doc.originalName}</h1>
          <p className="text-sm text-slate-500">Status: {doc.status}</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/audit/${id}`} className="btn-secondary">View audit trail</Link>
          {doc.status === "Pending" && doc.sentAt && (
            <button onClick={handleRemind} disabled={reminding} className="btn-secondary">
              {reminding ? "Sending..." : "Send reminder"}
            </button>
          )}
          {doc.status === "Signed" && !doc.signedFilePath && (
            <button onClick={handleFinalize} className="btn-primary">Finalize signed PDF</button>
          )}
          {doc.signedFilePath && (
            <a href={`${API_BASE}/docs/${id}/signed-file`} className="btn-secondary">
              Download signed PDF
            </a>
          )}
          {doc.certificateFilePath && (
            <a href={`${API_BASE}/docs/${id}/certificate`} className="btn-primary">
              Download certificate
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="card overflow-auto">
          <div className="relative inline-block">
            <PDFDocument file={pdfSource}>
              <PDFPage pageNumber={1} width={600} />
            </PDFDocument>
            {fields
              .filter((f) => f.page === 1)
              .map((f) => {
                const c = colorForSigner(f.signerId);
                return (
                  <div
                    key={f._id}
                    className={`absolute z-20 rounded border-2 ${c.border} ${c.bg}/80 px-2 py-1 text-xs font-medium ${c.text}`}
                    style={{ left: `${f.x}%`, top: `${f.y}%` }}
                  >
                    {f.status === "signed" ? `✅ ${f.value}` : `${FIELD_ICON[f.fieldType] || "✏️"} ${FIELD_LABEL[f.fieldType] || "Field"}`}
                  </div>
                );
              })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card h-fit">
            <h2 className="mb-2 font-semibold text-slate-800">Signing order</h2>
            <ul className="space-y-2">
              {signers.map((s, i) => {
                const c = SIGNER_COLORS[i % SIGNER_COLORS.length];
                const STATUS_LABEL = {
                  pending: "Not yet sent",
                  sent: "Waiting for signature",
                  viewed: "Opened the link",
                  signed: "✅ Signed",
                  declined: "❌ Declined",
                };
                return (
                  <li key={s._id} className="flex items-center gap-2 text-sm">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${c.dot}`} />
                    <span className="font-medium text-slate-700">{i + 1}. {s.name}</span>
                    <span className="ml-auto text-xs text-slate-500">{STATUS_LABEL[s.status]}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="card h-fit">
            <h2 className="mb-2 font-semibold text-slate-800">Fields</h2>
            {fields.length === 0 ? (
              <p className="text-sm text-slate-500">No fields were placed on this document.</p>
            ) : (
              <ul className="space-y-1 text-sm text-slate-600">
                {fields.map((f) => (
                  <li key={f._id}>
                    {FIELD_LABEL[f.fieldType] || "Field"} ({f.signerName}) — {f.status === "signed" ? `✅ ${f.value}` : "⏳ pending"}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
