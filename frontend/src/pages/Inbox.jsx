// Inbox / Agreements page, styled after DocuSign's folder + table layout.
// Replaces the old plain Dashboard.jsx.
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios";

const FOLDERS = [
  { key: "Inbox", label: "Inbox" },
  { key: "Sent", label: "Sent" },
  { key: "Completed", label: "Completed" },
  { key: "ActionRequired", label: "Action Required" },
];

const STATUS_PROGRESS = {
  Pending: { width: "w-1/4", color: "bg-brand-500", label: "Need to sign" },
  Signed: { width: "w-full", color: "bg-emerald-500", label: "Completed" },
  Rejected: { width: "w-full", color: "bg-red-500", label: "Declined" },
};

export default function Inbox() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [folder, setFolder] = useState("Inbox");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const navigate = useNavigate();

  useEffect(() => {
    load();
  }, [statusFilter]);

  async function load() {
    setLoading(true);
    try {
      const params = statusFilter !== "All" ? { status: statusFilter } : {};
      const { data } = await api.get("/docs", { params });
      setDocs(data);
    } finally {
      setLoading(false);
    }
  }

  const visible = useMemo(() => {
    let list = docs;
    if (folder === "Sent") list = list.filter((d) => d.sentAt);
    if (folder === "Completed") list = list.filter((d) => d.status === "Signed");
    if (folder === "ActionRequired") list = list.filter((d) => d.status === "Rejected");
    if (search.trim()) {
      list = list.filter((d) => d.originalName.toLowerCase().includes(search.trim().toLowerCase()));
    }
    return list;
  }, [docs, folder, search]);

  return (
    <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
      {/* Sidebar */}
      <aside className="w-56 shrink-0">
        <button onClick={() => navigate("/prepare")} className="mb-6 w-full rounded-lg bg-brand-700 py-2.5 font-semibold text-white hover:bg-brand-900">
          Start Now
        </button>

        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Envelopes</p>
        <nav className="space-y-1">
          {FOLDERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFolder(f.key)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                folder === f.key ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main table */}
      <div className="min-w-0 flex-1">
        <h1 className="mb-4 text-2xl font-bold text-slate-800">{FOLDERS.find((f) => f.key === folder)?.label}</h1>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            placeholder="Search Inbox and Folders"
            className="input max-w-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="input w-auto"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {["All", "Pending", "Signed", "Rejected"].map((s) => (
              <option key={s} value={s}>
                {s === "All" ? "Status: All" : s}
              </option>
            ))}
          </select>
        </div>

        <div className="card overflow-hidden p-0">
          {loading ? (
            <p className="p-6 text-sm text-slate-500">Loading...</p>
          ) : visible.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Nothing here yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Change</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => {
                  const p = STATUS_PROGRESS[d.status];
                  return (
                    <tr key={d._id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link to={`/documents/${d._id}`} className="font-medium text-slate-800 hover:underline">
                          {d.originalName}
                        </Link>
                        {d.signers?.length > 0 && (
                          <p className="text-xs text-slate-500">
                            {d.signers.length === 1
                              ? `To: ${d.signers[0].name}`
                              : `${d.signers.filter((s) => s.status === "signed").length} of ${d.signers.length} signed`}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="w-28">
                          <div className="h-1 rounded-full bg-slate-100">
                            <div className={`h-1 rounded-full ${p.width} ${p.color}`} />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{p.label}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(d.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/documents/${d._id}`}
                          className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-900"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
