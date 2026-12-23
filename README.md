# SURAKSHA 360

**Women & Child Protection and Safety Intelligence Platform** combining **SafeSight AI** (public infrastructure defect reporting & risk prioritization) and **ChildEye** (privacy-first, role-restricted child protection intake, SOS alerting, and case coordination).

> **Demo & Privacy Notice:** All seeded records, cases, and images in this repository are **synthetic demonstration data**. SURAKSHA 360 is a coordination prototype and does **not** replace official emergency services (**112** National Emergency, **1098** CHILDLINE India, **181** Women Helpline).

---

## Key Modules

### 1. SafeSight AI — Infrastructure Safety & Risk Prioritization
- **Citizen Issue Reporting:** Submit reports with title, description, zone name, GPS coordinates, and optional photo evidence.
- **Explainable CV Defect Analysis (`backend/ai_engine.py`):** Uses **Pillow + NumPy** to inspect uploaded images strictly for *physical infrastructure defects* (zero facial/biometric processing):
  - Mean frame luminance & dark-zone coverage
  - Structural edge-gradient fragmentation
  - Surface anomaly / corrosion tone ratio
  - 3×3 grid localization producing a defect class, confidence score, and bounding box
  - Supported defect classes: `Damaged Streetlight`, `Broken Pathway / Pothole`, `Blocked Walkway / Obstruction`, `Unsafe Public Facility`, `Low-Visibility Blind Spot`
- **Duplicate & Cluster Detection:** Combines cosine text similarity (with stopword filtering) and Haversine GPS proximity (≤ 600 m) to surface related reports and increment recurrence counts.
- **Explainable Risk Scoring (0–100):** Aggregates visual severity (up to 35), recurrence clustering (up to 25), vulnerable-corridor proximity (school/hostel/campus/hospital or transit/market hubs, up to 24), and unresolved duration (up to 15) into `critical`, `high`, `moderate`, or `low` priority levels.
- **Municipal Operations Workflow:** Interactive **Leaflet** map and status pipeline (`reported` → `triaged` → `assigned` → `in_repair` → `resolved`) with team assignment.

### 2. ChildEye — Privacy-First Child Protection Module
- **Public Helplines & Privacy Guarantees:** Exposes 24×7 helpline directory (`112`, `1098`, `181`, `1800-121-2830`) and explicit privacy commitments.
- **Confidential Intake:** Citizens or counselors can submit a `missing_report`, `sighting_tip`, or `support_request` and receive **only** a confidential receipt code (`CE-2026-XXXX`). No child profiles, photos, or live locations are ever shown publicly.
- **Automatic Duplicate Clustering:** Links similar protection intakes via NLP + geo-proximity into shared cluster IDs (`CLU-XXX`) for officer triage.
- **SOS Broadcast Alerts:** Triggers urgent SOS notifications (`SOS-2026-XXXX`) polled by verified Child Protection Officers and Command Center Leads, supporting `active` → `acknowledged` → `dispatched` → `resolved` transitions.
- **Restricted Case Vault:** Accessible only to `caseworker` and `admin` roles for case status updates, urgency adjustment, human verification, officer assignment, and timestamped follow-up notes.

### 3. Unified Intelligence & Audit Logs
- **Analytics Overview:** KPIs, defect breakdown by category and zone, and trend series visualized with **Recharts**.
- **Audit Trail:** Logs authentication, infrastructure submissions/updates, protected intake submissions, restricted case views, SOS actions, and follow-up notes.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic, SQLite, PyJWT, Pillow, NumPy |
| **Frontend** | React 18, Vite 6, Tailwind CSS v4, Leaflet, Recharts, Lucide React |
| **Auth** | PBKDF2-HMAC-SHA256 password hashing (100,000 iterations) + HS256 JWT Bearer tokens (12h expiry) |

---

## Project Structure

```text
suraksha-360/
├── backend/
│   ├── main.py              # FastAPI app, REST endpoints, CORS, static /uploads mount
│   ├── ai_engine.py         # Pillow/NumPy CV analyzer, NLP + Haversine matcher, risk scorer
│   ├── auth.py              # PBKDF2 hashing, JWT creation/verification, RBAC dependencies
│   ├── database.py          # SQLite schema initialization, seeding, audit logging
│   ├── suraksha360.db       # Auto-created SQLite database (with synthetic seed data)
│   └── uploads/             # Uploaded & generated synthetic infrastructure sample images
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js       # Proxies /api and /uploads to http://127.0.0.1:8000
    └── src/
        ├── App.jsx
        ├── api.js           # Fetch wrapper with Bearer token & localStorage session helpers
        ├── offlineStore.js  # Offline fallback cache, synthetic seed & sync queue helpers
        ├── context/
        │   └── AuthContext.jsx
        └── components/
            ├── TopCommandBar.jsx
            ├── AuthModal.jsx
            ├── PublicReportView.jsx
            ├── SafeSightOpsView.jsx
            ├── ChildEyeVaultView.jsx
            ├── IntelligenceAuditView.jsx
            └── LeafletMap.jsx
```

---

## Getting Started

### Prerequisites
- **Python 3.9+**
- **Node.js 18+** and **npm**

### 1. Start the Backend (FastAPI)

From `suraksha-360/backend`:

```bash
pip install fastapi uvicorn python-multipart pyjwt pillow numpy
uvicorn main:app --reload --port 8000
```

- On first startup, `init_db()` automatically creates `suraksha360.db`, generates synthetic sample images in `backend/uploads/`, and seeds demo users, infrastructure reports, child protection cases, and audit logs.
- Optional environment variable: `SURAKSHA_SECRET_KEY` (overrides the default dev JWT signing key).
- API health check: `http://127.0.0.1:8000/api/health`
- Interactive API docs (Swagger UI): `http://127.0.0.1:8000/docs`

### 2. Start the Frontend (React + Vite)

In a second terminal, from `suraksha-360/frontend`:

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/uploads` requests directly to `http://127.0.0.1:8000`.

### Production Build (Frontend)

```bash
cd frontend
npm run build
npm run preview
```

---

## Demo Accounts & Roles

All demo accounts share the password **`suraksha123`**:

| Username | Role | Badge | Access Scope |
| --- | --- | --- | --- |
| `citizen.demo` | `public` | `PUB-1042` | Submit SafeSight reports, public ChildEye intake & SOS, view safety map |
| `municipal.eng` | `authority` | `GHMC-408` | SafeSight operations, update infrastructure repair status & teams, view audit logs |
| `child.officer` | `caseworker` | `CWC-119` | ChildEye restricted case vault, SOS acknowledgement/dispatch, case notes, audit logs |
| `admin.cmd` | `admin` | `CMD-001` | Full command-center access across SafeSight, ChildEye, analytics, and audit logs |

---

## API Endpoints Overview

### Auth & Health
- `GET /api/health` — Service status check
- `GET /api/auth/demo-accounts` — List seeded demo accounts
- `POST /api/auth/login` — Authenticate and receive JWT access token
- `GET /api/auth/me` — Get current authenticated user (`auth`)

### SafeSight AI (Infrastructure)
- `POST /api/safesight/analyze-preview` — Preview CV defect analysis without saving
- `GET /api/safesight/reports` — List reports (supports `status_filter` and `risk_filter`)
- `POST /api/safesight/reports` — Submit report with optional image upload (multipart form)
- `PATCH /api/safesight/reports/{report_id}/status` — Update repair status / assigned team (`authority`, `admin`)

### ChildEye (Protected Module)
- `GET /api/childeye/resources` — Public helplines & privacy guarantees
- `POST /api/childeye/public-submit` — Submit confidential intake; returns receipt code only
- `POST /api/childeye/sos` — Trigger urgent SOS broadcast alert
- `GET /api/childeye/cases` — List restricted cases & notes (`caseworker`, `admin`)
- `PATCH /api/childeye/cases/{case_id}/status` — Update case status/urgency/verification (`caseworker`, `admin`)
- `POST /api/childeye/cases/{case_id}/notes` — Add follow-up note (`caseworker`, `admin`)
- `GET /api/childeye/sos` — List recent SOS alerts & active count (`caseworker`, `admin`)
- `PATCH /api/childeye/sos/{alert_id}/acknowledge` — Acknowledge/dispatch/resolve SOS (`caseworker`, `admin`)

### Analytics & Audit
- `GET /api/analytics/overview` — KPIs, category stats, zone stats, and trend series
- `GET /api/audit-logs` — Latest 40 audit log entries (`authority`, `caseworker`, `admin`)

---

## Team

Built by **Team-13 Executioners** (Demo Mode with Synthetic Data).
