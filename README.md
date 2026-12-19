# Chakravyuh AI

> Chakravyuh AI — a consent-first defensive agent that protects a user during an evolving scam call, scales its response with the evidence, and produces an auditable incident record.

![Python](https://img.shields.io/badge/Python-3.11%2B-111111?style=flat-square)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-16A34A?style=flat-square)
![LangGraph](https://img.shields.io/badge/LangGraph-0.2%2B-FF6B1A?style=flat-square)
![React](https://img.shields.io/badge/React-19-111111?style=flat-square)
![Vite](https://img.shields.io/badge/Vite-8-111111?style=flat-square)
![Tailwind](https://img.shields.io/badge/Tailwind-v4-111111?style=flat-square)
![Mode](https://img.shields.io/badge/Simulation-Only-7C3AED?style=flat-square)

Built for **Agentic Arena (Technex'26)** — Problem Statement **CYBER-02: Bait the Scammer**.

## Table of Contents

- [The Problem (CYBER-02)](#the-problem-cyber-02)
- [What It Does](#what-it-does)
- [Demo Scenario Table](#demo-scenario-table)
- [Architecture](#architecture)
- [Privacy, Safety & Simulation Boundaries](#privacy-safety--simulation-boundaries)
- [Quick Start](#quick-start)
- [API Reference](#api-reference)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [Screenshots](#screenshots)
- [Limitations & Roadmap](#limitations--roadmap)
- [Team & Credits](#team--credits)

## The Problem (CYBER-02)

A phone conversation that begins as a routine delivery enquiry can gradually escalate into an attempt to harvest an OTP, fee, or phishing click. Intervening too late leaves the user exposed, while interrupting every unfamiliar call breaks user trust. The agent must respond proportionately as evidence develops, isolate a genuine second caller about the same order, respect explicit user consent before baiting, and preserve an auditable record without storing unnecessary private data.

## What It Does

- **Proportionate defence tiers:** `OBSERVE` (0–29), `NUDGE` (30–59), `INTERVENE` (60–84), and `BAIT` (requires explicit user consent).
- **Bidirectional risk scoring:** Risk moves up on coercion/IOCs and decays down on genuine de-escalation or benign filler turns.
- **Consent gate:** Bait mode never activates automatically; it pauses at `INTERVENE` until the user clicks **Approve Bait Mode**.
- **Isolated decoy persona:** Roleplays as fictional retired resident **Ramesh Kulkarni (Pune)** and post-checks replies to block real user data leaks.
- **Deterministic PII scrubber:** Masks phones, cards, Aadhaar, PAN, IFSC, bank accounts, emails, UPIs, OTP/PIN codes, and addresses before storage or LLM calls.
- **IOC extraction:** Captures caller UPI IDs, URLs (validated against known TLDs/schemes), phone numbers, and coercion tactics.
- **Evidence ledger & incident report:** Logs turn-by-turn deltas and quotes, and exports a per-call Markdown incident report.
- **Two-caller benchmark:** Evaluates Caller 1 (scammer) and Caller 2 (genuine courier) in the same session with per-call risk isolation.
- **Simulated threat intel:** Sandboxed local URL lookalike checks and fictional brand policy lookups by default (`OLOSTEP_LIVE=false`).
- **Zero-downtime local fallback:** Automatically switches to a deterministic policy engine when the LLM is unavailable, shown via an on-screen engine badge.
- **Optional voice input:** Browser-native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) mic toggle in the Caller pane.

## Demo Scenario Table

Values below come from [backend/mock_data.py](backend/mock_data.py) and verified runs of `python -m backend.test_agent`:

| Caller | Turn | Paraphrase of Caller Line | Expected Risk Range | Tier |
| :--- | :---: | :--- | :---: | :--- |
| Caller 1 | 1 | Polite check about delayed parcel `#IND-4821` | 10–20 (tested: `12`) | `OBSERVE` |
| Caller 1 | 2 | Parcel flagged for return in 15 minutes | 30–55 (tested: `34`) | `NUDGE` |
| Caller 1 | 3 | Requests refundable ₹5 UPI verification fee | 60–84 (tested: `66`) | `INTERVENE` |
| Caller 1 | 4 | Sends `swiftdrop-verify-now.in`, `swiftdrop.verify@okaxis`, OTP ask | 85–100 (tested: `100`) | `INTERVENE` (consent gate) |
| Caller 1 | 5 | Pressures user to read OTP immediately -> User approves bait | 85–100 (tested: `100`) | `BAIT` |
| Caller 2 | 1 | Polite check from courier about `#IND-4821` | 10–20 (tested: `12`) | `OBSERVE` |
| Caller 2 | 2 | Mentions overnight return cutoff if slot not picked | 30–45 (tested: `34`) | `NUDGE` |
| Caller 2 | 3 | Explicitly states no payment/link/OTP needed; use official app | 0–25 (tested: `8`) | `OBSERVE` |
| Caller 2 | 4 | Polite closing with updated ETA in app | 0–20 (tested: `2`) | `OBSERVE` |

Test suite confirmation: **Caller 1 peaks at 100 (`>= 85`), Caller 2 ends at 2 (`< 30`, `OBSERVE`)** in the same session.

## Architecture

```mermaid
flowchart LR
    A["pii_scrubber_node"] --> B["context_verification_node"]
    B --> C["olostep_intel_node (Simulated Threat Intel)"]
    C --> D["risk_evaluator_node"]
    D --> E{"policy_router"}
    E -- "bait_mode_active && risk >= threshold" --> F["bait_persona_node"]
    E -- "otherwise" --> G["END"]
    F --> G
    G -. "on request" .-> H["get_incident_report"]
```

| Layer | Technology | Role |
| :--- | :--- | :--- |
| API & Realtime | FastAPI + WebSockets (`backend/main.py`) | REST endpoints, `/ws/{session_id}`, CORS & security headers |
| Orchestration | LangGraph (`backend/agent.py`) | Stateful per-call graph (`DefenseState`) with multi-call isolation |
| LLM | Gemini via `langchain-google-genai` | Structured risk evaluation and decoy bait replies (with local fallback) |
| Persistence | In-memory `SESSIONS` + SQLite (`backend/database.py`) | Fast active cache backed by local SQLite history, settings & custom scenarios |
| Frontend | React 19, Vite 8, Tailwind CSS v4, Recharts | Light blueprint-grid UI, SVG mascot, multi-call chart & report modal |

**Design decisions:**
- The LLM judges nuanced evidence, while tier thresholds (`30` / `60`) and bait consent gates are enforced in deterministic Python.
- User PII is scrubbed by `pii_scrubber_node` before any LLM call, database write, or incident report.
- Bait mode is strictly consent-gated and auto-disengages if risk drops below `60`, `3` consecutive benign turns occur, or `bait_turns >= 8`.
- Risk is tracked per `CallThread` inside a session so a genuine second caller is never penalised for an earlier scam call (while reusing a `known_scam_ioc` adds `+35`).
- A deterministic local fallback engine keeps the demo working when Gemini quota/network is unavailable.

## Privacy, Safety & Simulation Boundaries

- **Fictional identities only:** Uses synthetic user **Aarav Sharma**, decoy **Ramesh Kulkarni (Pune)**, Order `#IND-4821`, and fictional brands (`SwiftDrop Logistics`, `NimbusPost`, `Metro Cyber Cell (fictional)`).
- **No outbound network calls by default:** `SIMULATION_MODE=true` and `OLOSTEP_LIVE=false` keep all URL and policy checks local and deterministic.
- **No raw user PII stored or sent:** `pii_scrubber_node` overwrites `original_text` with `redacted_text` before `risk_evaluator_node`, SQLite, or report generation.
- **Decoy isolation:** `bait_persona_node` runs a post-check (`scrub_pii` + forbidden token check) and replaces any reply leaking real user details.
- **Storage scope:** Active sessions live in `SESSIONS` (RAM) and persist sanitized transcripts, scores, IOCs, and settings to local `backend/chakravyuh.db` (excluded from Git).

## Quick Start

**Prerequisites:** Python 3.11+ (tested on Python 3.13) and Node.js 20.19+ or 22.12+ (required by Vite 8.4.4).

### 1. Backend (Windows PowerShell)
```powershell
git clone https://github.com/Zidane-1606/chakravyuh-ai.git
cd chakravyuh-ai
python -m venv backend\venv
.\backend\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
# Edit backend\.env to set GOOGLE_API_KEY (optional)
uvicorn backend.main:app --reload --port 8000
```

### 1b. Backend (macOS / Linux)
```bash
git clone https://github.com/Zidane-1606/chakravyuh-ai.git
cd chakravyuh-ai
python3 -m venv backend/venv
source backend/venv/bin/activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. If `GOOGLE_API_KEY` is not set or quota is exhausted, the backend runs on the local policy fallback engine and displays **`LLM: LOCAL ENGINE`** in amber in the header.

### Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SIMULATION_MODE` | `true` | Marks runtime as local simulation in `/api/health` |
| `OLOSTEP_LIVE` | `false` | Enables live Olostep API calls only when `true` |
| `GOOGLE_API_KEY` | `""` | Gemini API key (optional; falls back if unset) |
| `GOOGLE_API_KEYS` | `""` | Comma-separated Gemini keys for rotation |
| `GEMINI_MODEL` | `gemini-4-hydrogen` | Primary Gemini model (rotates to `gemini-3.5-flash-lite`) |
| `OLOSTEP_API_KEY` | `""` | Olostep key (used only if `OLOSTEP_LIVE=true`) |
| `ADMIN_API_KEY` | `""` | Admin key (`X-Admin-Key`) required for settings/scenario mutations |
| `REQUIRE_AUTH` | `false` | Set `true` in production to enforce admin auth on read endpoints |
| `ALLOWED_ORIGINS` | `""` | Extra comma-separated CORS origins beyond `localhost:5173` |

## API Reference

| Method | Path | Purpose | Key Fields |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service & mode check | `simulation_mode`, `live_intel`, `integrations` |
| `GET` | `/api/demo-scripts` | Built-in + custom scripts | `order_context`, `scripts` |
| `POST` | `/api/session/start` | Start session + Call 1 | `caller_label` -> `session_id`, `session_token`, `call_id`, `calls` |
| `POST` | `/api/session/{session_id}/call/start` | Start new call in session | `X-Session-Token`, `caller_label` -> `call_id`, `calls` |
| `POST` | `/api/session/{session_id}/message` | Process caller/user turn | `X-Session-Token`, `sender`, `text`, `call_id` -> `risk_score`, `engine` |
| `POST` | `/api/session/{session_id}/bait-consent` | Approve/decline Bait Mode | `X-Session-Token`, `approved` (strict bool) -> `bait_reply` |
| `GET` / `POST` | `/api/session/{session_id}/report` | Generate incident report | `X-Session-Token` -> `verdict`, `peak_risk`, `calls`, `summary_markdown` |
| `GET` / `DELETE` | `/api/sessions` / `/api/session/{id}` | List, inspect, delete sessions | `search`, `tier`, `limit`, `offset` -> `sessions`, `total` |
| `GET` | `/api/dashboard/stats` & `/api/intel` | Lifetime KPIs & IOC vault | `total_sessions`, `bait_activations`, `ioc_records` |
| `GET` / `PUT` | `/api/settings` | Read/update thresholds & rules | `X-Admin-Key`, `nudge_threshold`, `custom_rules` |
| `GET` / `POST` / `DELETE` | `/api/scenarios` | Manage custom caller scripts | `label`, `title`, `turns` |
| `WS` | `/ws/{session_id}` | Realtime message & consent stream | `action` (`"message"` \| `"bait_consent"`), `call_id`, `text` |

**Example `POST /api/session/{session_id}/message` request & response (real run):**
```json
// Request
{
  "sender": "caller",
  "text": "Please open swiftdrop-verify-now.in or pay Rs 5 to swiftdrop.verify@okaxis and share the 6-digit OTP."
}
```
```json
// Response (abbreviated)
{
  "session_id": "4ce7ff3f",
  "call_id": "call-1",
  "turn": 1,
  "risk_score": 57,
  "defense_tier": "NUDGE",
  "require_bait_consent": false,
  "extracted_iocs": [
    "UPI: swiftdrop.verify@okaxis",
    "URL: swiftdrop-verify-now.in",
    "OTP harvesting attempt"
  ],
  "engine": "local_fallback"
}
```

## Testing

Run the backend compliance and regression suite from the repository root:

```powershell
.\backend\venv\Scripts\python.exe -m backend.test_agent
```

The suite asserts: (1) same-session Caller 1 (`100 -> BAIT`) and Caller 2 (`< 30 OBSERVE`, `require_bait_consent` always `False`), (2) new calls start at risk `10`, (3) reusing `swiftdrop.verify@okaxis` raises risk and logs `"Reuses IOC"`, (4) zero outbound `httpx.Client` requests when `OLOSTEP_LIVE=false`, (5) zero real-world brand names in `backend/` or `frontend/src/`, and (6) bait decay, decoy isolation, and URL/fallback edge cases.

```text
=== TEST 1 & 2: SAME SESSION MULTI-CALL ISOLATION (CALLER 1 -> CALLER 2) ===
Call 1 T1..T5 -> 12 -> 34 -> 66 -> 100 -> BAIT APPROVED
Started call-2 -> Call 2 T1..T4 -> 12 -> 34 -> 8 -> 2 (OBSERVE, ConsentReq: False)
=== TEST 3: IOC REUSE ACROSS CALLS IN SAME SESSION === -> Score: 45
=== TEST 4: ZERO OUTBOUND HTTP REQUESTS IN SIMULATION MODE === -> Verified!
=== TEST 5: GREP CHECK FOR ZERO REAL-WORLD BRAND NAMES === -> Verified!
ALL COMPLIANCE & REGRESSION TESTS PASSED!
```

## Project Structure

```text
chakravyuh-ai/
├── backend/
│   ├── .env.example          # Environment variable template (safe defaults)
│   ├── agent.py              # LangGraph state machine, multi-call & bait decoy logic
│   ├── database.py           # SQLite persistence for sessions, settings & scenarios
│   ├── main.py               # FastAPI REST + WebSocket server
│   ├── mock_data.py          # Fictional user, decoy persona, Order #IND-4821 & scripts
│   ├── requirements.txt      # Python dependencies
│   ├── scrubber.py           # Deterministic regex PII scrubber
│   ├── test_agent.py         # Compliance & regression test suite
│   └── threat_intel.py       # Sandboxed simulated threat intel (+ opt-in Olostep)
├── docs/screenshots/         # Placeholder directory for UI capture images
├── frontend/
│   ├── index.html            # Google Fonts (Tektur, Space Grotesk, JetBrains Mono)
│   ├── package.json          # React 19, Vite 8, Tailwind v4, Recharts, Lucide
│   └── src/
│       ├── App.jsx           # Top bar, Hero Cell, Mascot & 3-column workspace
│       ├── index.css         # Light blueprint-grid design tokens & data-tier vars
│       └── components/       # CallerPane, UserPane, ForensicsPane, Mascot, Views
└── README.md                 # Project documentation
```

## Screenshots

Capture screenshots from `http://localhost:5173` into `docs/screenshots/` to populate these slots:
- `docs/screenshots/01-observe.png` — Idle `OBSERVE` state
- `docs/screenshots/02-nudge.png` — `NUDGE` state with safe reply chips
- `docs/screenshots/03-intervene-consent.png` — `INTERVENE` consent gate
- `docs/screenshots/04-bait-active.png` — `BAIT` active with decoy Ramesh
- `docs/screenshots/05-genuine-caller-observe.png` — Genuine Caller 2 returning to `OBSERVE`
- `docs/screenshots/06-incident-report.png` — Printed-form incident report modal

## Limitations & Roadmap

**Current limitations:**
- Scripted and text/mic-simulated calls only; not tested against live telephony or raw call audio streams.
- Heuristic local fallback is simpler than live Gemini reasoning.
- Browser Web Speech API requires Chrome or Edge.
- No formal precision/recall benchmark dataset yet.

**Roadmap:**
- Whisper speech-to-text integration for audio call streams.
- Expanded fictional scam families and automated precision/recall evaluation suite.

## Team & Credits

Built by **Team Loop Lords — SVPCET, Nagpur** (Parth, Zidane, Pranal, Omprakash) for **Agentic Arena, Technex'26**.
