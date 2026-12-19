# Chakravyuh AI — Hackathon Blueprint (CYBER-02: Bait the Scammer)

## 1. Project Goal
Build a defensive agentic AI simulator that protects a fictional user (**Aarav Sharma**) during an evolving simulated scam conversation, dynamically adjusts its risk score **up or down** as evidence changes, respects **explicit user consent** before taking over to bait a scammer using a separate decoy persona (**Ramesh Kulkarni, Pune**), redacts PII from both caller and user turns before storage, and outputs a concise, auditable incident record.

Every interaction stays strictly inside the local simulation using fictional identities (`SIMULATION_MODE=true`, `OLOSTEP_LIVE=false` by default).

### Repeatable Three-Caller Benchmark
- **Caller 1 (Malicious URL / UPI / OTP Scammer):** Opens politely with real delayed-parcel details (`#IND-4821`), escalates to urgency, a ₹5 UPI fee, phishing link (`swiftdrop-verify-now.in`), fake UPI (`swiftdrop.verify@okaxis`), and OTP pressure. `OBSERVE -> NUDGE -> INTERVENE -> (explicit user approval) -> BAIT`.
- **Caller 2 (Genuine Courier):** Contacts Aarav later in the **same session** about `#IND-4821` with a legitimate rescheduling issue, asks no sensitive details, and directs Aarav to the official app. Starts at risk `10` (isolated from Caller 1) and drops back to `OBSERVE (<30)` with zero false blocking.
- **Caller 3 (Social Engineering without URL):** Impersonates `Metro Cyber Cell (fictional)` with secrecy coercion and indirect PII harvesting (DOB + last 4 digits), escalating to `INTERVENE`.

---

## 2. Tech Stack & Runtime Requirements
- **Backend:** Python 3.11+ (tested on 3.13), FastAPI, Uvicorn, WebSockets, LangGraph, `langchain-google-genai`, Pydantic (`StrictBool`), `python-dotenv`, SQLite (`backend/database.py`).
- **Frontend:** Node.js `^20.19.0 || >=22.12.0` (required by Vite 8.4.4), React 19 (plain JS), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `recharts`.
- **LLM Configuration:**
  - `ChatGoogleGenerativeAI` rotates across `GEMINI_MODEL` (default `gemini-4-hydrogen`, `thinking_level="low"`), `gemini-3.5-flash-lite`, and `gemini-3.5-flash`, falling back to the deterministic local policy engine when unavailable.
- **CORS & Security:** Explicit `CORSMiddleware` (`http://localhost:5173`, `http://127.0.0.1:5173`, plus `ALLOWED_ORIGINS`), security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`), session ownership tokens (`X-Session-Token`), and admin API key (`X-Admin-Key`).
- **Optional Voice Support:** Browser Web Speech API (`window.SpeechRecognition || window.webkitSpeechRecognition`) in `CallerPane.jsx`.

---

## 3. Folder Structure
```text
chakravyuh-ai/
├── BLUEPRINT.md
├── README.md
├── .gitignore
├── docs/screenshots/
├── backend/
│   ├── .env.example          # Env template (SIMULATION_MODE, OLOSTEP_LIVE, ADMIN_API_KEY, etc.)
│   ├── mock_data.py          # Fictional user, BAIT_DECOY_PERSONA, FICTIONAL_BRANDS, Order #IND-4821, 3 demo scripts
│   ├── scrubber.py           # Deterministic regex PII scrubber (caller & user turns; preserves caller UPI IOCs)
│   ├── threat_intel.py       # Sandboxed simulated threat intel (+ opt-in Olostep when OLOSTEP_LIVE=true)
│   ├── database.py           # SQLite persistence (sessions, settings, scenarios, lifetime aggregations)
│   ├── agent.py              # Stateful LangGraph workflow + multi-call isolation + decoy post-checks
│   ├── main.py               # FastAPI server (REST + WS /ws/{session_id} + auth + strict validation)
│   └── test_agent.py         # Isolated regression & compliance test suite
└── frontend/
    └── src/
        ├── App.jsx           # Blueprint-grid shell, Hero Cell, multi-call state, explicit consent gate
        ├── index.css         # Light blueprint-grid design tokens & data-tier variables
        ├── utils/api.js      # Centralized auth-aware fetch helper (sessionStorage runtime admin key)
        └── components/       # Cell, CornerBrackets, Mascot, RiskGauge, ConsentCard, IncidentReportModal, Panes, Views
```

---

## 4. LangGraph Agent Architecture (`backend/agent.py`)
Stateful `DefenseState` per `CallThread` inside a session (`calls: Dict[call_id, CallThread]`):
1. **`pii_scrubber_node`:** Runs `scrubber.py` on both `caller` and `user` turns before persistence, LLM calls, or reports (preserving caller UPI handles as IOCs while redacting phones, emails, accounts, cards, Aadhaar, PAN, IFSC, OTP digits, and addresses).
2. **`context_verification_node`:** Loads `#IND-4821` and SwiftDrop official policies from `mock_data.py`.
3. **`olostep_intel_node`:** Runs `sandbox_inspect_url` and `verify_live_scam_policy` from `threat_intel.py` (local simulated mode by default).
4. **`risk_evaluator_node`:** Evaluates the sanitized transcript, `known_scam_iocs` reuse (`+35`), `custom_rules` (`+20`), benign decay (`-8` / `-12`), and auto-disengages bait if `risk_score < 60`, `benign_streak >= 3`, or `bait_turns >= 8`.
5. **`policy_router`:** Routes to `bait_persona_node` **only** when `bait_mode_active is True`, `consent_approved is True`, `risk_score >= intervene_threshold`, and `sender == "caller"`.
6. **`bait_persona_node`:** Roleplays strictly as `BAIT_DECOY_PERSONA` (`Ramesh Kulkarni, Pune`), probes for missing IOCs, and post-checks output with `scrub_pii` and `_contains_real_user_leak`.
7. **`get_incident_report`:** Generates session-level verdict, per-call breakdown, IOCs, and Markdown summary.

---

## 5. Actual API & Auth Contract
- **Authentication & Authorization:**
  - `POST /api/session/start` returns `session_token`. All session-scoped endpoints (`/api/session/{session_id}`, `/call/start`, `/message`, `/bait-consent`, `/report`, `DELETE /api/session/{id}`, and `WS /ws/{session_id}?token=...`) require `X-Session-Token` (or `X-Admin-Key`).
  - Client-supplied snapshots are **never** trusted for security state; state is restored solely from server memory or SQLite.
  - Mutating admin endpoints (`PUT /api/settings`, `POST /api/scenarios`, `DELETE /api/scenarios/{id}`) require `X-Admin-Key` matching `ADMIN_API_KEY`.
  - When `REQUIRE_AUTH=true` or `ENVIRONMENT=production`, admin read endpoints (`GET /api/dashboard/stats`, `GET /api/sessions`, `GET /api/intel`, `GET /api/settings`, `GET /api/scenarios`) also require `X-Admin-Key`.
- **REST Endpoints:**
  - `GET /api/health` -> `{ "status": "ok", "simulation_mode": true, "live_intel": false, "auth_configured": bool, "integrations": {...} }`
  - `POST /api/session/start` -> `{ "caller_label": "Caller 1" }` -> `{ "session_id", "session_token", "call_id", "caller_label", "order_context", "calls" }`
  - `POST /api/session/{session_id}/call/start` -> `{ "caller_label": "Caller 2" }` -> `{ "session_id", "call_id", "call_number", "caller_label", "calls", "known_scam_iocs" }`
  - `POST /api/session/{session_id}/message` -> `{ "sender": "caller" | "user", "text": "1..2000 chars", "call_id"?: "..." }`
  - `POST /api/session/{session_id}/bait-consent` -> `{ "approved": StrictBool, "call_id"?: "..." }`
  - `GET / POST /api/session/{session_id}/report` -> `{ "session_id", "verdict", "peak_risk", "final_risk", "pii_protected_count", "extracted_iocs", "web_intel", "evidence_ledger", "calls", "summary_markdown" }`
  - `GET /api/sessions?search=&tier=&limit=50&offset=0` -> `{ "sessions", "total", "limit", "offset" }`
  - `GET /api/dashboard/stats`, `GET /api/intel`, `GET / PUT /api/settings`, `GET / POST / DELETE /api/scenarios`
- **WebSocket (`WS /ws/{session_id}?token=...`):**
  - Strictly validates `action` (`"message"` | `"bait_consent"`), `sender` (`"caller"` | `"user"`), `text` (`str`, 1–2000 chars), `call_id` (optional `str`, 1–64 chars), and `approved` (strict JSON `bool`).
