// Home dashboard styled after DocuSign's "Welcome back" screen:
// hero banner with quick actions, Tasks list, Overview counts, Agreement Activity feed.
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/docs")
      .then(({ data }) => setDocs(data))
      .finally(() => setLoading(false));
  }, []);

  const pending = docs.filter((d) => d.status === "Pending");
  const signed = docs.filter((d) => d.status === "Signed");
  const rejected = docs.filter((d) => d.status === "Rejected");

  return (
    <div>
      {/* Hero banner */}
      <div className="bg-brand-hero px-4 py-16 text-center text-white">
        <h1 className="text-3xl font-semibold">Welcome back, {user?.name}</h1>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => navigate("/prepare")}
            className="flex items-center gap-2 rounded-lg bg-white/10 px-5 py-2.5 font-medium ring-1 ring-white/40 hover:bg-white/20"
          >
            Start
          </button>
          <button
            onClick={() => navigate("/prepare")}
            className="flex items-center gap-2 rounded-lg bg-white/10 px-5 py-2.5 font-medium ring-1 ring-white/40 hover:bg-white/20"
          >
            ✎ Sign Document
          </button>
          <button
            onClick={() => navigate("/prepare")}
            className="flex items-center gap-2 rounded-lg bg-white/10 px-5 py-2.5 font-medium ring-1 ring-white/40 hover:bg-white/20"
          >
            ▷ Get Signatures
          </button>
          <button
            disabled
            title="Templates aren't implemented in this MVP"
            className="flex items-center gap-2 rounded-lg bg-white/5 px-5 py-2.5 font-medium text-white/50 ring-1 ring-white/20"
          >
            ▦ Use Envelope Template
          </button>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[2fr_1fr]">
        {/* Tasks */}
        <div className="space-y-6">
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-slate-800">TASKS ({pending.length})</h2>
              {pending.length > 0 && (
                <Link to="/inbox" className="text-sm text-brand-600 hover:underline">
                  See all →
                </Link>
              )}
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : pending.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing waiting on you right now.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {pending.slice(0, 5).map((d) => (
                  <li key={d._id}>
                    <Link
                      to={`/documents/${d._id}`}
                      className="flex items-center justify-between py-3 hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-3">
                        <span>✎</span>
                        <div>
                          <p className="text-sm font-medium text-slate-800">{d.originalName}</p>
                          <p className="text-xs text-slate-500">
                            {(() => {
                              const current = d.signers?.find((s) => s.status !== "signed");
                              return current ? `Waiting on ${current.name || current.email}` : "Not sent yet";
                            })()}
                          </p>
                        </div>
                      </div>
                      <span className="text-slate-400">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Agreement Activity */}
          <div className="card">
            <h2 className="mb-3 font-semibold text-slate-800">AGREEMENT ACTIVITY</h2>
            {docs.length === 0 ? (
              <p className="text-sm text-slate-500">No documents yet — upload your first one.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {docs.slice(0, 6).map((d) => (
                  <li key={d._id} className="py-3">
                    <Link to={`/documents/${d._id}`} className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-800">{d.originalName}</p>
                        <p className="text-xs text-slate-500">{new Date(d.createdAt).toLocaleDateString()}</p>
                      </div>
                      <div className="w-32">
                        <div className="h-1.5 rounded-full bg-slate-100">
                          <div
                            className={`h-1.5 rounded-full ${
                              d.status === "Signed"
                                ? "w-full bg-emerald-500"
                                : d.status === "Rejected"
                                ? "w-full bg-red-500"
                                : "w-1/4 bg-brand-500"
                            }`}
                          />
                        </div>
                        <p className="mt-1 text-right text-xs text-slate-500">
                          {d.status === "Pending" ? "You need signature" : d.status}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Overview */}
        <div className="card h-fit">
          <h2 className="mb-4 font-semibold text-slate-800">OVERVIEW</h2>
          <dl className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Waiting for others</dt>
              <dd className="font-semibold text-slate-800">{pending.length}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Expiring soon</dt>
              <dd className="font-semibold text-slate-800">0</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Completed</dt>
              <dd className="font-semibold text-slate-800">{signed.length}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Rejected</dt>
              <dd className="font-semibold text-slate-800">{rejected.length}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
