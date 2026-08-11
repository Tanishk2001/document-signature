// "Use template" - bind each role on a template ("Signer 1", "Signer 2", ...)
// to a real name/email for this one envelope, then hand off to
// POST /api/templates/:id/use, which creates a real Document + Signers +
// Signature fields from the template's layout. The template itself is
// untouched, so it's ready to use again for the next contract.
import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../api/axios";

export default function UseTemplate() {
  const { id } = useParams();
  const [template, setTemplate] = useState(null);
  const [assignments, setAssignments] = useState({}); // role -> { name, email }
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    load();
  }, [id]);

  async function load() {
    try {
      const { data } = await api.get(`/templates/${id}`);
      setTemplate(data);
      setSubject(`Complete with DocSign: ${data.originalName}`);
      const initial = {};
      data.roles.forEach((r) => {
        initial[r.role] = { name: "", email: "" };
      });
      setAssignments(initial);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load template.");
    }
  }

  function updateAssignment(role, patch) {
    setAssignments((prev) => ({ ...prev, [role]: { ...prev[role], ...patch } }));
  }

  async function handleCreate() {
    const recipients = Object.entries(assignments).map(([role, v]) => ({
      role,
      name: v.name.trim(),
      email: v.email.trim(),
    }));
    if (recipients.some((r) => !r.email)) {
      return setError("Every role needs an email address.");
    }

    setSubmitting(true);
    setError("");
    try {
      const { data } = await api.post(`/templates/${id}/use`, { recipients, subject, message });
      navigate(`/documents/${data.documentId}`);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create envelope from template.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!template) return <p className="p-8 text-slate-500">Loading template...</p>;

  const sortedRoles = [...template.roles].sort((a, b) => a.order - b.order);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/templates" className="text-slate-400 hover:text-slate-600">✕</Link>
          <div>
            <h1 className="text-lg font-semibold text-slate-800">Use "{template.name}"</h1>
            <p className="text-xs text-slate-400">
              {template.fields.length} field{template.fields.length === 1 ? "" : "s"} already laid out — just say
              who fills each role.
            </p>
          </div>
        </div>
        <button onClick={handleCreate} disabled={submitting} className="btn-primary">
          {submitting ? "Creating..." : "Create envelope"}
        </button>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}

      <div className="card mb-6">
        <h2 className="mb-1 font-semibold text-slate-800">Assign roles</h2>
        <p className="mb-4 text-xs text-slate-400">
          Recipients sign in this order — the next role only gets their link once the one above signs.
        </p>

        <div className="space-y-2">
          {sortedRoles.map((r) => (
            <div key={r._id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2">
              <span className="flex h-7 w-24 shrink-0 items-center justify-center rounded-full bg-brand-100 px-2 text-xs font-bold text-brand-700">
                {r.order}. {r.role}
              </span>
              <input
                className="input flex-1"
                placeholder="Name"
                value={assignments[r.role]?.name || ""}
                onChange={(e) => updateAssignment(r.role, { name: e.target.value })}
              />
              <input
                type="email"
                className="input flex-1"
                placeholder="Email *"
                value={assignments[r.role]?.email || ""}
                onChange={(e) => updateAssignment(r.role, { email: e.target.value })}
              />
            </div>
          ))}
        </div>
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
