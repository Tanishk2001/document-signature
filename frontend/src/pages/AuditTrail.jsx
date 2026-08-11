// Day 10: Audit Trail - view who did what, when, from where
import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../api/axios";

export default function AuditTrail() {
  const { id } = useParams();
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    api.get(`/audit/${id}`).then(({ data }) => setLogs(data));
  }, [id]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to={`/documents/${id}`} className="mb-4 inline-block text-sm text-brand-600 hover:underline">
        ← Back to document
      </Link>
      <h1 className="mb-6 text-2xl font-bold text-slate-800">Audit Trail</h1>

      {logs.length === 0 ? (
        <p className="text-slate-500">No activity logged yet.</p>
      ) : (
        <ol className="relative border-l border-slate-200 pl-6">
          {logs.map((log) => (
            <li key={log._id} className="mb-6">
              <div className="absolute -ml-[29px] mt-1 h-3 w-3 rounded-full bg-brand-500" />
              <p className="font-medium text-slate-800">{log.action.replaceAll("_", " ")}</p>
              <p className="text-xs text-slate-500">
                {new Date(log.createdAt).toLocaleString()} · by {log.performedBy} · IP {log.ipAddress}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
