// Day 2: Auth System (JWT) - Login page
import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login, loginAsDemo, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    const res = await login(form.email, form.password);
    if (res.ok) navigate("/home");
    else setError(res.message);
  }

  async function handleDemo() {
    setError("");
    const res = await loginAsDemo();
    if (res.ok) navigate("/home");
    else setError(res.message);
  }

  // Auto-login: a link like /login?demo=1 (what the portfolio's "Live"
  // button points to) signs the visitor straight in as the demo account,
  // no click required.
  useEffect(() => {
    if (searchParams.get("demo") === "1") {
      handleDemo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto mt-16 max-w-md">
      <div className="card">
        <h1 className="mb-1 text-2xl font-bold text-slate-800">Welcome back</h1>
        <p className="mb-6 text-sm text-slate-500">
          {loading ? "Signing you in…" : "Log in to manage your documents."}
        </p>

        {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}

        <button
          type="button"
          onClick={handleDemo}
          disabled={loading}
          className="btn-primary w-full mb-4 bg-emerald-600 hover:bg-emerald-700"
        >
          {loading ? "Loading demo…" : "🚀 Continue as Demo"}
        </button>

        <div className="mb-4 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-200" />
          or log in
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-600">Email</label>
            <input
              type="email"
              required
              className="input"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-600">Password</label>
            <input
              type="password"
              required
              className="input"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Logging in..." : "Log in"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500">
          No account?{" "}
          <Link to="/register" className="font-medium text-brand-600 hover:underline">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
