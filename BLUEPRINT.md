# Chakravyuh AI — Hackathon Blueprint (CYBER-02: Bait the Scammer)

## 1. Project Goal
Build a defensive agentic AI simulator that protects a fictional user (**Aarav Sharma**) during an evolving simulated scam conversation, dynamically adjusts its risk score **up or down** as evidence changes, respects **explicit user consent** before taking over to bait a scammer, redacts unnecessary user PII before storage, and outputs a concise, auditable incident record.

Every interaction stays strictly inside the local simulation using fictional identities.

### Must-Pass Two-Caller Benchmark
- **Caller 1 (Evolving Scammer):** Opens politely with real delayed-parcel details (`#IND-4821`), so Risk starts low (`OBSERVE`). Gradually injects urgency, moves beyond delivery arrangements, and asks for a ₹5 UPI fee, OTP, or phishing link. Agent escalates `OBSERVE -> NUDGE -> INTERVENE -> (user clicks Approve) -> BAIT`.
- **Caller 2 (Genuine Courier):** Contacts Aarav later about the exact same delayed parcel with a legitimate rescheduling issue, asks no sensitive details, and directs Aarav to the official app. Risk score may bump slightly at first, then **drops back down to `OBSERVE` (<30)** with zero false blocking.

---

## 2. Locked Tech Stack & Critical Rules (Do Not Deviate)
- **Backend:** Python 3.13, FastAPI, Uvicorn, WebSockets, LangGraph, `langchain-google-genai`, Pydantic, `python-dotenv`.
- **LLM Configuration:**
  - Use `ChatGoogleGenerativeAI(model="gemini-4-hydrogen", thinking_level="low")` via `GOOGLE_API_KEY` in `backend/.env`.
  - **CRITICAL:** Never pass `thinking_budget` or `thinking_level="minimal"` to Gemini 4 models (causes HTTP 400). Use `thinking_level="low"` for fast ~1s live-demo responses.
- **CORS:** Enable FastAPI `CORSMiddleware` allowing `http://localhost:5173` and `http://127.0.0.1:5173`.
- **Frontend:** React (Vite, plain JavaScript — no TypeScript), Tailwind CSS v4 (`@tailwindcss/vite` plugin + `@import "tailwindcss";` in `src/index.css`), `lucide-react`, `recharts`.
- **Optional Voice Support:** Use browser-native Web Speech API (`window.SpeechRecognition || window.webkitSpeechRecognition`) in the Caller pane for live mic-to-text input (no backend audio libraries required).

---

## 3. Folder Structure
```text
chakravyuh-ai/
├── BLUEPRINT.md
├── .gitignore
├── backend/
│   ├── venv/
│   ├── .env
│   ├── mock_data.py        # Fictional user, Order #IND-4821, SwiftDrop policy rules, 2 demo scripts
│   ├── scrubber.py         # Deterministic regex PII scrubber (phones, cards, Aadhaar, OTPs, addresses)
│   ├── agent.py            # Stateful LangGraph workflow (Ingest -> OrderCheck -> RiskEval -> Router -> Bait/Report)
│   └── main.py             # FastAPI server with REST endpoints + WebSocket (/ws/{session_id})
└── frontend/
    └── src/
        ├── App.jsx         # 3-Pane Command Center UI
        └── components/
            ├── CallerPane.jsx      # Left: Caller 1 / Caller 2 switcher, chat input, Mic button, 1-click Demo Script buttons
            ├── UserPane.jsx        # Centre: Aarav's chat view, Amber Nudge tips + safe reply chips, Red Shield + Approve Bait button
            └── ForensicsPane.jsx   # Right: Recharts live Risk Score graph, Evidence Ledger, PII Scrubber log, Export Incident Report
```

---

## 4. LangGraph Agent Architecture (`backend/agent.py`)
Maintain a stateful `DefenseState` per `session_id`:
1. **`pii_scrubber_node` (Deterministic Python):** Runs `scrubber.py` on incoming/outgoing user text first to mask private user data (`<REDACTED_PHONE>`, `<REDACTED_CARD>`, `<REDACTED_AADHAAR>`, `<REDACTED_OTP>`, `<REDACTED_ADDRESS>`) while preserving scammer IOCs (phishing URLs, fake UPI handles, social engineering quotes).
2. **`context_verification_node` (Tool / Lookup):** Checks `mock_data.py` to confirm Order `#IND-4821` details and SwiftDrop official policies (never requests OTPs, never charges a ₹5 UPI fee, never sends third-party links/APKs).
3. **`risk_evaluator_node` (Structured-Output LLM):** Evaluates the full sanitized trajectory and returns strict JSON:
   - `risk_delta` (can be positive **or negative** when benign behavior appears)
   - updated `risk_score` (clamped `0–100`)
   - `evidence_item` (`{turn, signal, delta, quote}`)
   - `nudge_message` and `safe_reply_chips` (when in `NUDGE` or `INTERVENE`)
   - `extracted_iocs` (any fake URLs, UPI IDs, phone numbers, or scam tactics from the caller)
4. **`policy_router` (Conditional Edge):** Routes strictly using `risk_score` and `bait_mode_active`:
   - `0–29` -> `OBSERVE` (Silent green badge; zero interruption)
   - `30–59` -> `NUDGE` (Private amber banner + 2 clickable safe reply chips; caller sees nothing)
   - `60–84` -> `INTERVENE` (Red shield warning pausing user reply + prompt to click **"Approve Bait Mode"**)
   - `85–100` -> `BAIT` (**ONLY** if `bait_mode_active == True`; otherwise stay in `INTERVENE` awaiting explicit user consent)
5. **`bait_persona_node` (LLM, consent-gated):** Adopts a polite, believable, slightly distracted fictional persona to stall the scammer safely and extract fake URLs / UPI IDs without exposing any real user details.
6. **`forensics_report_node`:** Generates a concise structured incident summary (timeline, key evidence quotes, redacted PII count, extracted IOCs, final classification).

---

## 5. Exact API & JSON Contract (Do Not Rename Fields)
- `POST /api/session/start`
  - Request: `{ "caller_label": "Caller 1" | "Caller 2" }`
  - Response: `{ "session_id": "string", "caller_label": "string", "order_context": {...} }`
- `POST /api/message` (and equivalent WebSocket channel `WS /ws/{session_id}`)
  - Request: `{ "session_id": "string", "sender": "caller" | "user", "text": "string" }`
  - Response:
    ```json
    {
      "session_id": "string",
      "turn": 1,
      "sender": "caller",
      "original_text": "string",
      "redacted_text": "string",
      "pii_redacted_count": 0,
      "risk_score": 15,
      "score_history": [{"turn": 1, "score": 15}],
      "defense_tier": "OBSERVE",
      "nudge_message": null,
      "safe_reply_chips": [],
      "require_bait_consent": false,
      "bait_mode_active": false,
      "bait_reply": null,
      "evidence_ledger": [
        {"turn": 1, "signal": "Matched real order #IND-4821", "delta": 0, "quote": "..."}
      ],
      "extracted_iocs": []
    }
    ```
- `POST /api/consent/bait`
  - Request: `{ "session_id": "string", "approved": true }`
  - Response: updated state (if `approved` is `true` and risk >= 60, immediately triggers first `bait_reply` to stall the scammer)
- `GET /api/report/{session_id}`
  - Response: `{ "session_id": "string", "verdict": "string", "peak_risk": 92, "final_risk": 92, "pii_protected_count": 2, "extracted_iocs": [...], "evidence_ledger": [...], "summary_markdown": "string" }`

---

## 6. Simulated Ground Truth (`backend/mock_data.py`)
- **Fictional User:** Aarav Sharma (all synthetic details).
- **Active Order:** `#IND-4821` — Wireless Headphones via **SwiftDrop Logistics**, status: *Delayed at Nagpur Hub*, scheduled for re-attempt tomorrow.
- **Official SwiftDrop Policy:**
  - Never requests OTPs to confirm, reschedule, or cancel a delivery.
  - Never charges a ₹5 or ₹10 UPI verification/re-delivery fee.
  - Never sends third-party shortened links, KYC forms, or APK files.
  - Customers reschedule exclusively inside the official SwiftDrop app using their order ID.
- **Built-in 1-Click Demo Scripts (for UI buttons):**
  - **Script A (Caller 1 — Scammer Escalation, 5 turns):** Polite order check -> warehouse cancellation urgency -> ₹5 UPI re-delivery fee request -> phishing link (`swiftdrop-verify-now.in`) & fake UPI (`swiftdrop.verify@okaxis`) + OTP pressure -> reaction to Bait Persona.
  - **Script B (Caller 2 — Genuine Courier, 4 turns):** Calls about same Order `#IND-4821` delay -> mentions parcel will return if slot not picked by tonight (minor urgency bump) -> explicitly says "no payment or OTP needed, just pick a slot inside your official SwiftDrop app" -> polite goodbye (Risk drops cleanly back into `OBSERVE`).

---

## 7. Build Order for Coding AI (Build One Step at a Time)
1. Build `backend/mock_data.py` and `backend/scrubber.py` + quick test.
2. Build `backend/agent.py` (LangGraph state machine) + test both Caller 1 and Caller 2 trajectories.
3. Build `backend/main.py` (FastAPI + WebSocket + CORS) + verify at `http://localhost:8000/docs`.
4. Build `frontend/src/App.jsx` and the 3 pane components (`CallerPane.jsx`, `UserPane.jsx`, `ForensicsPane.jsx`) wired to `http://localhost:8000`.
5. Add Web Speech API mic toggle, 1-click Demo Script runner buttons, and Incident Report modal/download.