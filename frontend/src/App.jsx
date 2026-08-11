import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Home from "./pages/Home";
import Inbox from "./pages/Inbox";
import PrepareEnvelope from "./pages/PrepareEnvelope";
import DocumentViewer from "./pages/DocumentViewer";
import SignDocument from "./pages/SignDocument";
import AuditTrail from "./pages/AuditTrail";
import Templates from "./pages/Templates";
import TemplateBuilder from "./pages/TemplateBuilder";
import UseTemplate from "./pages/UseTemplate";
import ComingSoon from "./pages/ComingSoon";

export default function App() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Public tokenized signer route - no auth required */}
        <Route path="/sign/:token" element={<SignDocument />} />

        <Route
          path="/home"
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />
        {/* Old path, kept working so any bookmarks/links still resolve */}
        <Route path="/dashboard" element={<Navigate to="/inbox" replace />} />
        <Route
          path="/inbox"
          element={
            <ProtectedRoute>
              <Inbox />
            </ProtectedRoute>
          }
        />
        <Route
          path="/prepare"
          element={
            <ProtectedRoute>
              <PrepareEnvelope />
            </ProtectedRoute>
          }
        />
        {/* Old upload path, redirect to the new Prepare Envelope flow */}
        <Route path="/upload" element={<Navigate to="/prepare" replace />} />
        <Route
          path="/documents/:id"
          element={
            <ProtectedRoute>
              <DocumentViewer />
            </ProtectedRoute>
          }
        />
        <Route
          path="/audit/:id"
          element={
            <ProtectedRoute>
              <AuditTrail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/templates"
          element={
            <ProtectedRoute>
              <Templates />
            </ProtectedRoute>
          }
        />
        <Route
          path="/templates/:id/edit"
          element={
            <ProtectedRoute>
              <TemplateBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="/templates/:id/use"
          element={
            <ProtectedRoute>
              <UseTemplate />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute>
              <ComingSoon
                title="Reports"
                description="Analytics on turnaround time, completion rate, and volume across all your envelopes."
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <ComingSoon
                title="Admin"
                description="Manage users, roles, and organization-wide settings for a team account."
              />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </div>
  );
}
