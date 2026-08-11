import React from "react";

export default function ComingSoon({ title, description }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center">
      <div className="card">
        <div className="mb-3 text-3xl">🚧</div>
        <h1 className="mb-2 text-xl font-bold text-slate-800">{title}</h1>
        <p className="text-sm text-slate-500">{description}</p>
        <p className="mt-4 text-xs text-slate-400">
          Not built in this MVP — the 2-week plan focused on the core
          upload → sign → audit trail flow. This tab is wired up so it goes
          somewhere real instead of silently doing nothing.
        </p>
      </div>
    </div>
  );
}
