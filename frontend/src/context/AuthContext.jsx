// Day 2 (auth) + Day 7 (protected routes support)
import React, { createContext, useContext, useEffect, useState } from "react";
import api from "../api/axios";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(false);

  function persistSession({ user, accessToken, refreshToken }) {
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("accessToken", accessToken);
    localStorage.setItem("refreshToken", refreshToken);
    setUser(user);
  }

  async function register(name, email, password) {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/register", { name, email, password });
      persistSession(data);
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err.response?.data?.message || "Registration failed." };
    } finally {
      setLoading(false);
    }
  }

  async function login(email, password) {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      persistSession(data);
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err.response?.data?.message || "Login failed." };
    } finally {
      setLoading(false);
    }
  }

  // One-click demo access — no credentials needed. Hits a backend endpoint
  // that finds (or creates, on first use) a fixed demo account.
  async function loginAsDemo() {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/demo-login");
      persistSession(data);
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err.response?.data?.message || "Demo login failed." };
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem("user");
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, register, login, loginAsDemo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
