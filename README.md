# DocSign — Document Signature App

A secure, full-stack digital signature platform (MERN stack) that lets users
upload PDF documents, place signature fields, share tokenized signing links,
and generate legally traceable signed PDFs with a full audit trail —
inspired by DocuSign / Adobe Sign.

This repo is the **finished implementation** of the 2-week build plan you
laid out. Every file below is tagged with the Day it corresponds to, so you
can read the code in the same order you planned to build it.

---

## 🗂️ Project structure

```
document-signature-app/
├── backend/                  Node.js + Express + MongoDB API
│   ├── config/db.js               Day 1  — Mongo connection
│   ├── models/
│   │   ├── User.js                Day 2  — auth user schema
│   │   ├── Document.js            Day 3/9 — upload + tokenized link + status
│   │   ├── Signature.js           Day 5  — signature field schema
│   │   └── AuditLog.js            Day 10 — audit trail schema
│   ├── middleware/
│   │   ├── auth.js                Day 2  — JWT protection
│   │   └── audit.js               Day 10 — reusable audit logger
│   ├── routes/
│   │   ├── auth.js                Day 2  — register/login/refresh
│   │   ├── docs.js                Day 3/4/9/11 — upload, list, share, reject
│   │   ├── signatures.js          Day 5/6/8 — place fields, sign, finalize
│   │   └── audit.js               Day 10 — GET audit trail
│   ├── utils/
│   │   ├── pdfSign.js             Day 8  — pdf-lib PDF embedding
│   │   └── mailer.js              Day 9  — nodemailer (mock-mode fallback)
│   └── server.js                  Day 1  — Express app entry point
│
├── frontend/                 React (Vite) + Tailwind CSS SPA, restyled to
│   │                         match a DocuSign-style UI (purple branding,
│   │                         top tab bar, field palette, envelope flow)
│   └── src/
│       ├── api/axios.js           Axios client w/ JWT interceptor
│       ├── context/AuthContext.jsx Day 2/7 — auth state + protected routes
│       ├── components/
│       │   ├── Navbar.jsx         Top tab bar (Home/Agreements/Templates/Reports/Admin)
│       │   └── ProtectedRoute.jsx Day 7  — route guarding
│       └── pages/
│           ├── Login.jsx          Day 2
│           ├── Register.jsx       Day 2
│           ├── Home.jsx           "Welcome back" hero + Tasks/Overview/Activity widgets
│           ├── Inbox.jsx          Day 4/12 — folder sidebar + envelope table (was Dashboard.jsx)
│           ├── PrepareEnvelope.jsx Day 3/9 — upload + recipient + message, one page (was UploadDocument.jsx)
│           ├── DocumentViewer.jsx Day 5/6/8/9 — field-type palette + drag-drop + Finish/send
│           ├── SignDocument.jsx   Day 9/11 — public signer page (token link), per-field-type inputs
│           └── AuditTrail.jsx     Day 10
│
└── README.md                 (this file)
```

Day 7 (buffer/testing) and Day 13–14 (deployment + demo) are process steps,
not files — see the **Deployment** and **Testing** sections below for those.

---

## ✅ Feature checklist (what's actually implemented)

- [x] JWT auth (access + refresh tokens), bcrypt password hashing
- [x] Protected API routes + protected React routes
- [x] PDF-only upload via Multer, 15MB limit
- [x] **Home** dashboard: hero banner, Tasks (docs waiting on a signer),
      Overview counts, Agreement Activity feed — styled after DocuSign's
      "Welcome back" screen
- [x] **Inbox**: folder sidebar (Inbox/Sent/Completed/Action Required),
      search, status filter, table with a status progress bar per document
- [x] **Prepare Envelope**: one page combining document upload, recipient
      (name/email/"I also need to sign"), and subject/message — mirrors
      DocuSign's "Set Up Envelope" screen
- [x] **Field palette** on the document editor: Signature, Initial, Stamp,
      Date Signed, Name, First Name, Last Name, Email Address, Company,
      Title, Text, Checkbox — pick a field type, click the PDF to drop it
- [x] PDF preview in-browser via `react-pdf`
- [x] Fields stored as **percentage coordinates** (so they render correctly
      at any screen size — the "Day 6: coordinate system" concept)
- [x] Drag-to-reposition an existing field, persisted to the backend via
      `PATCH /api/signatures/:id`
- [x] "Finish" button sends the envelope (tokenized signing link) — decoupled
      from field placement so you can drop several fields before sending
- [x] Tokenized public signing link (`/sign/:token`) — no login required,
      each field renders the right input type (text, checkbox, date, etc.)
- [x] Email the signer their link (falls back to console-logging the link
      if you don't configure SMTP, so you can test without a mail server)
- [x] Signer can fill in every placed field and submit, or reject with a reason
- [x] Status lifecycle: `Pending → Signed / Rejected`
- [x] Remove a placed field before sending (persisted via
      `DELETE /api/signatures/:id`, blocked once the field is signed or the
      envelope has been sent)
- [x] Server-side PDF generation with `pdf-lib` that embeds the actual
      signature/text/checkbox marks into the original PDF, producing an
      immutable signed file
- [x] Audit trail: every meaningful action (upload, view, link sent, link
      opened, signed, rejected, finalized) is logged with timestamp, actor,
      IP address, and user agent
- [x] **Draw / Type / Upload signature capture** — signer page opens a modal
      (`frontend/src/components/SignaturePad.jsx`) instead of a plain typed
      box, same as Odoo Sign / DocuSign's signature adoption screen
- [x] **Multiple signers per document, sequential order** — recipients are
      now their own `Signer` records (`backend/models/Signer.js`), each with
      its own token. Signer #2 can't open or sign their link until #1 has
      signed (enforced server-side in `backend/utils/signingFlow.js`, not
      just hidden in the UI). Fields are assigned to a specific recipient
      and color-coded in the editor.
- [x] **Reusable templates** — upload a PDF once, place fields against
      roles ("Signer 1", "Signer 2", or custom names) instead of fixed
      people, then reuse the layout for every future contract
      (`backend/models/Template.js`, `backend/routes/templates.js`,
      `frontend/src/pages/Templates.jsx` / `TemplateBuilder.jsx` /
      `UseTemplate.jsx`).
- [x] **Completion certificate** — a separate proof-of-signing PDF with a
      SHA-256 hash of the finalized document and every signer's
      timestamp/IP/user-agent, generated automatically on finalize
      (`backend/utils/certificate.js`).
- [x] **Reminder emails** — manual "Send reminder" button plus an hourly
      scheduled sweep that nudges whoever's currently blocking a pending
      envelope, throttled and capped per signer
      (`backend/utils/reminderScheduler.js`).

---

## 🚀 Getting started

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # then edit MONGO_URI, JWT secrets, etc.
npm run dev                # nodemon, http://localhost:5000
```

You need a MongoDB instance — either install MongoDB locally or create a
free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster and paste its
connection string into `MONGO_URI`.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env       # points at your backend URL
npm run dev                 # http://localhost:5173
```

### 3. Try the full flow

1. Register a user → you land on **Home**.
2. Click **Start** or **Sign Document** → opens **Prepare Envelope**.
3. Upload a PDF, add a recipient name + email, optionally a subject/message
   → **Next: Add Fields**.
4. On the field editor, pick a field type from the left panel (Signature,
   Date Signed, Checkbox, etc.), click the PDF to drop it, drag to
   reposition. Click **Finish** to send the envelope — check your backend
   console if SMTP isn't configured, the signing link is printed there in
   mock mode.
5. Open that `/sign/:token` link (in an incognito tab, since it needs no
   login), fill in every field, and submit.
6. Back in your **Inbox**, the document status flips to **Signed**. Open it
   and click **Finalize signed PDF** to have `pdf-lib` embed everything
   into a real, downloadable PDF.
7. Click **View audit trail** to see the full timestamped log.

---

## 🧪 Testing (Day 7 buffer day)

The API is plain REST/JSON, so the fastest way to test it manually is
Postman or `curl`. A couple of examples:

```bash
# Register
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@example.com","password":"secret123"}'

# Upload (replace TOKEN)
curl -X POST http://localhost:5000/api/docs/upload \
  -H "Authorization: Bearer TOKEN" \
  -F "file=@/path/to/contract.pdf"
```

Import the routes above into a Postman collection to click through the
whole flow, exactly as Day 7 in the plan describes.

---

## ☁️ Deployment (Day 13)

- **Backend** → Render or Railway. Set the same environment variables from
  `.env.example` in the host's dashboard. Note: on ephemeral filesystems
  (like Render's free tier) uploaded/signed PDFs won't persist across
  restarts — swap `uploads/`/`signed/` writes for AWS S3 or Supabase
  Storage for a real production deployment.
- **Frontend** → Vercel or Netlify. Set `VITE_API_URL` to your deployed
  backend's `/api` URL.
- **Database** → MongoDB Atlas free tier.

---

## 🔒 Security notes / production hardening ideas

Note: dragging a field to reposition it now persists via
`PATCH /api/signatures/:id` (see `backend/routes/signatures.js` and
`frontend/src/pages/DocumentViewer.jsx`'s `handleDragEnd`).

Note: `frontend/src/api/axios.js` has a response interceptor — if a
request sent an auth token and the server says 401 (expired/invalid
token), the app clears the stale session and redirects to `/login`
instead of showing a confusing error banner mid-workflow.

Note: **Templates** is now a real feature (see below) — **Reports** and
**Admin** are still real routes that render an honest "not built in this
MVP" page (`frontend/src/pages/ComingSoon.jsx`) rather than silently doing
nothing; those two modules are out of scope for now.

---

## 📑 Templates (reusable PDF + field layout)

Gap #1 toward Odoo Sign / DocuSign parity: upload a PDF once, define its
field layout against **roles** ("Signer 1", "Signer 2", or custom names
like "Landlord"/"Tenant") instead of fixed people, and reuse it for every
future contract without redoing the field placement.

- `backend/models/Template.js` — owner, PDF (stored separately under
  `backend/templates/`, never touched by the envelope flow), an ordered
  `roles` array, and a `fields` array keyed by role name (mirrors
  `Signer`/`Signature` but keyed by role instead of a real recipient).
- `backend/routes/templates.js` — upload, rename, delete; role CRUD +
  reorder; field CRUD (same click-to-place pattern as
  `routes/signatures.js`); and `POST /:id/use`, which takes
  `{ recipients: [{ role, name, email }], subject, message }`, copies the
  template's PDF into a brand-new `Document`, creates one `Signer` per role
  (preserving signing order), and copies every template field onto the
  real signers — producing a normal envelope that's editable/sendable
  exactly like one built from scratch. The template itself is never
  mutated by this, so it stays reusable.
- Frontend: `pages/Templates.jsx` (list/upload/delete),
  `pages/TemplateBuilder.jsx` (the role-based field editor — same UX as
  `DocumentViewer.jsx`'s field palette, but "place fields for" a role chip
  instead of a real signer), `pages/UseTemplate.jsx` (bind a name/email to
  each role, then hand off to `/documents/:id` to review and send).

All three of the original next-gaps are now built:
1. ~~Reusable templates~~ ✅
2. ~~Completion certificate PDF~~ ✅ — `backend/utils/certificate.js` builds a
   separate PDF (document + envelope IDs, sent/completed timestamps, every
   signer's name/email/timestamp/IP/user-agent, and a SHA-256 hash of the
   finalized signed PDF for integrity verification) alongside
   `POST /api/signatures/finalize`. Stored as `Document.certificateFilePath`,
   downloadable via `GET /api/docs/:id/certificate`, button in
   `DocumentViewer.jsx`'s review mode.
3. ~~Reminder emails~~ ✅ — two ways to trigger one:
   - Manual: `POST /api/docs/:id/remind` (a "Send reminder" button on
     `DocumentViewer.jsx`) nudges whichever signer is currently blocking
     the chain.
   - Automatic: `backend/utils/reminderScheduler.js` sweeps hourly and
     reminds any blocking signer who's gone `REMINDER_INTERVAL_HOURS`
     (default 72h, `.env`) without acting, capped at
     `MAX_AUTO_REMINDERS` (3) per signer so a non-responsive recipient
     doesn't get spammed forever — a human can still send one more
     manually regardless of the cap. `Signer.remindersSentCount` /
     `lastReminderAt` track this; every reminder (manual or automatic) is
     logged to the audit trail as `REMINDER_SENT`.

Next gaps after these three, still roughly in order of what
small-business/agency buyers ask for:
4. Envelope expiry / auto-void after N days unsigned
5. Bulk send — same template, many independent (non-sequential) recipients
6. In-person/kiosk signing on one shared device
7. Signer authentication (SMS OTP / access code) before opening a link
8. Organization/team accounts with a shared template library
9. Webhooks / API keys for external systems to trigger sends
10. Custom branding (logo/colors) on signer pages and emails

Note: `frontend/src/pages/DocumentViewer.jsx` passes an authenticated
`{ url, httpHeaders }` object (not a plain URL string) to react-pdf's
`<Document file={...}>` — react-pdf fetches the PDF itself and won't go
through our axios interceptor, so without this the owner-only file route
(which requires a JWT) would 401 and show "Failed to load PDF file."

- Access tokens are short-lived (15m default); refresh tokens are longer
  (7d). Add refresh-token rotation/blacklisting for production use.
- File uploads are validated by MIME type; consider also validating the
  PDF header bytes server-side to fully prevent spoofed uploads.
- The public `/sign/:token` routes are intentionally unauthenticated —
  the UUID token is the access control. Consider adding link expiry and
  one-time-use enforcement for stronger guarantees.
- Move file storage to S3/Supabase before shipping to production so signed
  documents survive redeploys and scale horizontally.

---

## 📚 What each "Day" taught (for your resume / interview notes)

| Day | Concept | Where to look |
|----|----------|----------------|
| 1 | Project scaffolding, Express + Mongo setup | `backend/server.js`, `backend/config/db.js` |
| 2 | JWT auth, bcrypt | `backend/routes/auth.js`, `backend/middleware/auth.js` |
| 3 | Multer file upload | `backend/routes/docs.js` |
| 4 | REST APIs + PDF rendering in React | `frontend/src/pages/Dashboard.jsx`, `DocumentViewer.jsx` |
| 5 | Schema relations, position-based rendering | `backend/models/Signature.js` |
| 6 | Coordinate systems (%-based), drag UX | `frontend/src/pages/DocumentViewer.jsx` |
| 7 | Protected routes, integration testing | `frontend/src/components/ProtectedRoute.jsx` |
| 8 | Server-side PDF generation | `backend/utils/pdfSign.js` |
| 9 | Tokenized links, email | `backend/utils/mailer.js`, `frontend/src/pages/SignDocument.jsx` |
| 10 | Audit logging middleware | `backend/middleware/audit.js`, `AuditTrail.jsx` |
| 11 | Status flows (accept/reject) | `backend/routes/docs.js` (`/sign/:token/reject`) |
| 12 | Tailwind UI polish, status filters | `frontend/src/pages/Dashboard.jsx` |
| 13 | Deployment | see above |
| 14 | Final testing + demo | run through "Try the full flow" above and record it |

Good luck — this is a strong, resume-worthy project. 🚀
