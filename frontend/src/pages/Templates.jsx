// Templates — "upload once, reuse the layout" gap toward Odoo Sign /
// DocuSign templates. Lists this user's templates; each one is a PDF +
// field layout keyed by ROLE ("Signer 1", "Signer 2") instead of a fixed
// person, so the same template can be reused for different actual
// recipients every time (see TemplateBuilder.jsx and UseTemplate.jsx).
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios";

export default function Templates() {
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const { data } = await api.get("/templates");
      setTemplates(data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load templates.");
    }
  }

  async function onFileChosen(f) {
    if (!f) return;
    if (f.type !== "application/pdf") {
      setError("Only PDF files are supported.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", f);
      const { data: template } = await api.post("/templates/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      navigate(`/templates/${template._id}/edit`);
    } catch (err) {
      setError(err.response?.data?.message || "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function deleteTemplate(id, name) {
    if (!confirm(`Delete "${name}"? This can't be undone.`)) return;
    try {
      await api.delete(`/templates/${id}`);
      setTemplates((prev) => prev.filter((t) => t._id !== id));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete template.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Templates</h1>
          <p className="text-sm text-slate-500">
            Save a document + field layout once, then reuse it for repeat contracts.
          </p>
        </div>
        <label
          htmlFor="template-file-input"
          className={`btn-primary cursor-pointer ${uploading ? "pointer-events-none opacity-50" : ""}`}
        >
          {uploading ? "Uploading..." : "+ New template"}
          <input
            id="template-file-input"
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => onFileChosen(e.target.files[0])}
          />
        </label>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}

      {templates === null ? (
        <p className="text-sm text-slate-500">Loading templates...</p>
      ) : templates.length === 0 ? (
        <div className="card text-center">
          <div className="mb-3 text-3xl">📄</div>
          <h2 className="mb-1 font-semibold text-slate-800">No templates yet</h2>
          <p className="text-sm text-slate-500">
            Upload a PDF, define roles like "Signer 1" / "Signer 2" instead of fixed people, and place fields once —
            every future use just asks who fills each role.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {templates.map((t) => (
            <div key={t._id} className="card flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-800">{t.name}</h2>
                <p className="text-xs text-slate-500">
                  {t.roles.length} role{t.roles.length === 1 ? "" : "s"} · {t.fields.length} field
                  {t.fields.length === 1 ? "" : "s"} · updated {new Date(t.updatedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link to={`/templates/${t._id}/use`} className="btn-primary">
                  Use template
                </Link>
                <Link to={`/templates/${t._id}/edit`} className="btn-secondary">
                  Edit layout
                </Link>
                <button onClick={() => deleteTemplate(t._id, t.name)} className="btn-secondary text-red-600">
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
