// Signature capture modal — Draw / Type / Upload, mirrors Odoo Sign /
// DocuSign's signature adoption screen. Always resolves to a transparent
// PNG data URL so the backend can embed it with pdf-lib's embedPng, the
// same path already used for drawn signatures in pdfSign.js.
import React, { useEffect, useRef, useState } from "react";

const SCRIPT_FONTS = [
  { id: "dancing", label: "Dancing Script", family: "'Dancing Script', cursive" },
  { id: "caveat", label: "Caveat", family: "'Caveat', cursive" },
  { id: "vibes", label: "Great Vibes", family: "'Great Vibes', cursive" },
];

const CANVAS_W = 500;
const CANVAS_H = 180;

export default function SignaturePad({ label = "Signature", initialName = "", onSave, onClose }) {
  const [tab, setTab] = useState("draw");
  const [typedName, setTypedName] = useState(initialName);
  const [fontId, setFontId] = useState(SCRIPT_FONTS[0].id);
  const [uploadedSrc, setUploadedSrc] = useState(null);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [error, setError] = useState("");

  const drawCanvasRef = useRef(null);
  const typeCanvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);

  // --- Draw tab ---
  useEffect(() => {
    if (tab !== "draw") return;
    const canvas = drawCanvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1e293b";
  }, [tab]);

  function pointFromEvent(canvas, e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function startDraw(e) {
    e.preventDefault();
    drawingRef.current = true;
    lastPointRef.current = pointFromEvent(drawCanvasRef.current, e);
  }

  function moveDraw(e) {
    if (!drawingRef.current) return;
    e.preventDefault();
    const canvas = drawCanvasRef.current;
    const ctx = canvas.getContext("2d");
    const pt = pointFromEvent(canvas, e);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
    setHasDrawn(true);
  }

  function endDraw() {
    drawingRef.current = false;
  }

  function clearDraw() {
    const canvas = drawCanvasRef.current;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  // --- Type tab ---
  useEffect(() => {
    if (tab !== "type" || !typedName.trim()) return;
    const font = SCRIPT_FONTS.find((f) => f.id === fontId);
    const canvas = typeCanvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#1e293b";
      ctx.font = `48px ${font.family}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText(typedName.trim(), canvas.width / 2, canvas.height / 2);
    };

    if (document.fonts && document.fonts.load) {
      document.fonts.load(`48px ${font.family}`).then(draw).catch(draw);
    } else {
      draw();
    }
  }, [tab, typedName, fontId]);

  // --- Upload tab ---
  function handleUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setError("Please upload a PNG or JPG image.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => setUploadedSrc(reader.result);
    reader.readAsDataURL(file);
  }

  function handleSave() {
    setError("");
    if (tab === "draw") {
      if (!hasDrawn) return setError("Draw your signature first.");
      onSave(drawCanvasRef.current.toDataURL("image/png"));
    } else if (tab === "type") {
      if (!typedName.trim()) return setError("Type your name first.");
      onSave(typeCanvasRef.current.toDataURL("image/png"));
    } else if (tab === "upload") {
      if (!uploadedSrc) return setError("Choose an image file first.");
      onSave(uploadedSrc);
    }
  }

  const tabs = [
    { id: "draw", label: "Draw" },
    { id: "type", label: "Type" },
    { id: "upload", label: "Upload" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">Adopt your {label.toLowerCase()}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition ${
                tab === t.id ? "bg-white text-brand-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "draw" && (
          <div>
            <canvas
              ref={drawCanvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full cursor-crosshair rounded-lg border-2 border-dashed border-slate-300 bg-white touch-none"
              onMouseDown={startDraw}
              onMouseMove={moveDraw}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              onTouchStart={startDraw}
              onTouchMove={moveDraw}
              onTouchEnd={endDraw}
            />
            <div className="mt-2 flex items-center justify-between">
              <p className="text-xs text-slate-400">Draw with your mouse or finger.</p>
              <button onClick={clearDraw} className="text-xs font-medium text-brand-600 hover:underline">
                Clear
              </button>
            </div>
          </div>
        )}

        {tab === "type" && (
          <div>
            <input
              className="input mb-3"
              placeholder="Type your full name"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              autoFocus
            />
            <div className="mb-3 flex gap-2">
              {SCRIPT_FONTS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFontId(f.id)}
                  style={{ fontFamily: f.family }}
                  className={`flex-1 rounded-lg border px-2 py-2 text-lg ${
                    fontId === f.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-300 text-slate-600"
                  }`}
                >
                  {typedName.trim() || "Signature"}
                </button>
              ))}
            </div>
            <canvas
              ref={typeCanvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full rounded-lg border-2 border-dashed border-slate-300 bg-white"
            />
          </div>
        )}

        {tab === "upload" && (
          <div>
            <input type="file" accept="image/png,image/jpeg" onChange={handleUpload} className="mb-3 text-sm" />
            <div className="flex h-[180px] items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white">
              {uploadedSrc ? (
                <img src={uploadedSrc} alt="Uploaded signature" className="max-h-full max-w-full object-contain" />
              ) : (
                <p className="text-sm text-slate-400">PNG or JPG, transparent background recommended</p>
              )}
            </div>
          </div>
        )}

        {error && <p className="mt-2 text-sm text-red-500">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button onClick={handleSave} className="btn-primary">Adopt & apply</button>
        </div>
      </div>
    </div>
  );
}
