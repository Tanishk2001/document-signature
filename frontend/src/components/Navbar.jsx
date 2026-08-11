// Day 12: Dashboard UI Polish - restyled to match a DocuSign-style top tab bar
import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const TABS = [
  { to: "/home", label: "Home" },
  { to: "/inbox", label: "Agreements" },
  { to: "/templates", label: "Templates" },
  { to: "/reports", label: "Reports" },
  { to: "/admin", label: "Admin" },
];

function initials(name = "") {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5">
        <div className="flex items-center gap-8">
          <Link to="/home" className="flex items-center gap-2 text-lg font-bold text-brand-700">
            <span className="inline-block h-6 w-6 rounded bg-brand-600" />
            DocSign
          </Link>

          {user && (
            <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
              {TABS.map((t) => (
                <NavLink
                  key={t.to}
                  to={t.to}
                  className={({ isActive }) =>
                    `border-b-2 pb-[13px] pt-[13px] ${
                      isActive ? "border-brand-600 text-brand-700" : "border-transparent hover:text-slate-900"
                    }`
                  }
                >
                  {t.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        {user ? (
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-slate-500 sm:inline">0 Days Left</span>
            <button className="rounded-full bg-brand-700 px-4 py-1.5 font-medium text-white hover:bg-brand-900">
              View Plans
            </button>
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700"
              >
                {initials(user.name)}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500">{user.email}</div>
                  <button
                    className="block w-full px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50"
                    onClick={() => {
                      logout();
                      navigate("/login");
                    }}
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link to="/login" className="btn-secondary">Login</Link>
            <Link to="/register" className="btn-primary">Sign up</Link>
          </div>
        )}
      </div>
    </header>
  );
}
