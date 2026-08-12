// Template field-layout builder. Same click-to-place field palette as
// DocumentViewer.jsx's "preparing" mode, except fields are assigned to a
// ROLE ("Signer 1", "Signer 2", ...) rather than a real Signer record —
// that's what makes the layout reusable across different actual people.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Document as PDFDocument, Page as PDFPage, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import api from "../api/axios";

pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function authedFileSource(url) {
  const token = localStorage.getItem("accessToken");
  return { url, httpHeaders: token ? { Authorization: `Bearer ${token}` } : undefined };
}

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

const ROLE_COLORS = [
  { border: "border-brand-500", bg: "bg-brand-50", text: "text-brand-700", dot: "bg-brand-500" },
  { border: "border-emerald-500", bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
  { border: "border-amber-500", bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
  { border: "border-sky-500", bg: "bg-sky-50", text: "text-sky-700", dot: "bg-sky-500" },
  { border: "border-rose-500", bg: "bg-rose-50", text: "text-rose-700", dot: "bg-rose-500" },
];

export default function TemplateBuilder() {
  const { id } = useParams();
  const [template, setTemplate] = useState(null);
  const [name, setName] = useState("");
  const [activeRole, setActiveRole] = useState(null);
  const [selectedType, setSelectedType] = useState("signature");
  const [savingName, setSavingName] = useState(false);
  const pageRef = useRef(null);
  const pdfSource = useMemo(() => authedFileSource(`${API_BASE}/templates/${id}/file`), [id]);

  useEffect(() => {
    load();
  }, [id]);

  async function load() {
    const { data } = await api.get(`/templates/${id}`);
    setTemplate(data);
    setName(data.name);
    setActiveRole((prev) => prev || data.roles[0]?.role || null);
  }

  const sortedRoles = useMemo(
    () => (template ? [...template.roles].sort((a, b) => a.order - b.order) : []),
    [template]
  );
  const colorForRole = (role) => {
    const idx = sortedRoles.findIndex((r) => r.role === role);
    return ROLE_COLORS[idx % ROLE_COLORS.length] || ROLE_COLORS[0];
  };

  async function saveName() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === template.name) return;
    setSavingName(true);
    try {
      await api.patch(`/templates/${id}`, { name: trimmed });
      setTemplate((prev) => ({ ...prev, name: trimmed }));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to rename template.");
      setName(template.name);
    } finally {
      setSavingName(false);
    }
  }

  async function addRole() {
    const suggestion = `Signer ${template.roles.length + 1}`;
    const role = prompt("Role name (e.g. \"Signer 2\", \"Landlord\", \"Client\"):", suggestion);
    if (!role || !role.trim()) return;
    try {
      const { data: roles } = await api.post(`/templates/${id}/roles`, { role: role.trim() });
      setTemplate((prev) => ({ ...prev, roles }));
      setActiveRole(role.trim());
    } catch (err) {
      alert(err.response?.data?.message || "Failed to add role.");
    }
  }

  async function renameRole(roleId, oldName) {
    const next = prompt("Rename role:", oldName);
    if (!next || !next.trim() || next.trim() === oldName) return;
    try {
      const { data: updated } = await api.patch(`/templates/${id}/roles/${roleId}`, { role: next.trim() });
      setTemplate(updated);
      if (activeRole === oldName) setActiveRole(next.trim());
    } catch (err) {
      alert(err.response?.data?.message || "Failed to rename role.");
    }
  }

  async function removeRole(roleId, roleName) {
    if (template.roles.length === 1) return alert("A template needs at least one role.");
    if (!confirm(`Remove "${roleName}"? Any fields placed for this role will be deleted too.`)) return;
    try {
      const { data: updated } = await api.delete(`/templates/${id}/roles/${roleId}`);
      setTemplate(updated);
      if (activeRole === roleName) setActiveRole(updated.roles[0]?.role || null);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to remove role.");
    }
  }

  async function handlePageClick(e) {
    if (!pageRef.current) return;
    if (!activeRole) return alert("Add a role first.");
    const rect = pageRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    const { data: newField } = await api.post(`/templates/${id}/fields`, {
      role: activeRole,
      x: xPct,
      y: yPct,
      page: 1,
      fieldType: selectedType,
    });
    setTemplate((prev) => ({ ...prev, fields: [...prev.fields, newField] }));
  }

  // Mouse-based drag (more reliable than native HTML5 drag-and-drop for
  // absolute-positioned overlay elements). mousedown starts tracking;
  // mousemove updates position live; mouseup saves. A mousedown with no
  // movement is treated as a plain click, so it doesn't fire a wasted save.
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
      setTemplate((prev) => ({
        ...prev,
        fields: prev.fields.map((f) => (f._id === fieldId ? { ...f, x: xPct, y: yPct } : f)),
      }));
    }

    async function onUp(e) {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (!moved || !pageRef.current) return;
      const rect = pageRef.current.getBoundingClientRect();
      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      const yPct = ((e.clientY - rect.top) / rect.height) * 100;
      try {
        await api.patch(`/templates/${id}/fields/${fieldId}`, { x: xPct, y: yPct });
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
    setTemplate((prev) => ({ ...prev, fields: prev.fields.filter((f) => f._id !== fieldId) }));
    try {
      await api.delete(`/templates/${id}/fields/${fieldId}`);
    } catch (err) {
      console.error("Failed to delete field, reloading fields.", err);
      load();
    }
  }

  if (!template) return <p className="p-8 text-slate-500">Loading template...</p>;

  return (
    <div className="flex h-[calc(100vh-56px)] flex-col">
      <div className="flex items-center justify-between bg-brand-900 px-4 py-3 text-white">
        <div className="flex items-center gap-3">
          <Link to="/templates" className="text-white/70 hover:text-white">✕</Link>
          <input
            className="rounded bg-white/10 px-2 py-1 text-sm font-medium text-white placeholder-white/50 focus:bg-white/20 focus:outline-none"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            disabled={savingName}
          />
        </div>
        <Link to="/templates" className="rounded-lg bg-white px-4 py-1.5 text-sm font-semibold text-brand-900 hover:bg-slate-100">
          Done
        </Link>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Roles:</span>
        {sortedRoles.map((r) => {
          const c = colorForRole(r.role);
          return (
            <span
              key={r._id}
              className={`group flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${
                activeRole === r.role ? `${c.border} ${c.bg} ${c.text}` : "border-slate-200 text-slate-500"
              }`}
            >
              <button onClick={() => setActiveRole(r.role)} className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                {r.order}. {r.role}
              </button>
              <button onClick={() => renameRole(r._id, r.role)} className="hidden text-slate-400 hover:text-slate-700 group-hover:inline" title="Rename">
                ✎
              </button>
              <button onClick={() => removeRole(r._id, r.role)} className="hidden text-slate-400 hover:text-red-500 group-hover:inline" title="Remove">
                ✕
              </button>
            </span>
          );
        })}
        <button onClick={addRole} className="text-sm font-medium text-brand-600 hover:underline">
          + Add role
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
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
            Pick a role above, pick a field, then click the document to place it. Placed fields apply to whoever
            fills that role each time the template is used.
          </p>
        </aside>

        <div className="flex-1 overflow-auto bg-slate-100 p-8">
          <div className="relative mx-auto inline-block bg-white shadow" ref={pageRef}>
            <PDFDocument file={pdfSource}>
              <PDFPage pageNumber={1} width={700} onClick={handlePageClick} />
            </PDFDocument>

            {template.fields
              .filter((f) => f.page === 1)
              .map((f) => {
                const c = colorForRole(f.role);
                return (
                  <div
                    key={f._id}
                    draggable
                    onDragEnd={(e) => handleDragEnd(f._id, e)}
                    className={`group absolute z-20 cursor-move rounded border-2 ${c.border} ${c.bg}/90 px-2 py-1 text-xs font-medium ${c.text}`}
                    style={{ left: `${f.x}%`, top: `${f.y}%`, transform: "translate(-2px,-2px)" }}
                  >
                    {FIELD_ICON[f.fieldType] || "✏️"} {FIELD_LABEL[f.fieldType] || "Field"} · {f.role}
                    <button
                      onClick={(e) => removeField(f._id, e)}
                      className="ml-1 hidden text-red-500 group-hover:inline"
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
