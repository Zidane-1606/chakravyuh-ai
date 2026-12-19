# Chakravyuh AI

Chakravyuh AI is a defensive agentic AI system built for Agentic Arena (Technex'26, CYBER-02) that monitors simulated phone conversations in real time, detects evolving social-engineering and scam attempts, scales its defensive tier dynamically as evidence changes, asks for explicit user consent before handing off to an isolated decoy persona to bait scammers, and redacts sensitive PII from both caller and user turns before LLM processing or storage.

## Features

- **Proportionate defence tiers:** `OBSERVE` (0–29), `NUDGE` (30–59), `INTERVENE` (60–84), and `BAIT` (requires explicit user consent).
- **Bidirectional risk scoring:** Risk rises on coercion/IOCs and decays on genuine de-escalation or benign filler turns.
- **Explicit consent gate:** Bait mode pauses user replies at `INTERVENE` and activates only after the user clicks **Approve bait mode**.
- **Isolated decoy persona:** Roleplays as fictional retired resident **Ramesh Kulkarni (Pune)** and post-checks replies to prevent leaking user details.
- **Deterministic PII scrubber:** Masks phones, cards, Aadhaar, PAN, IFSC, bank accounts, emails, UPIs, OTP/PIN digits, and addresses before storage or LLM calls.
- **Multi-call isolation:** Tracks multiple callers (`Caller 1` scammer vs `Caller 2` genuine courier) in the same session without bleeding risk scores into legitimate calls.
- **Zero-downtime local fallback:** Falls back automatically to a deterministic policy engine when no Gemini API key or quota is available.

## Quick Start

**Prerequisites:** Python 3.11+ and Node.js 20.19+ or 22.12+ (for Vite 8).

### Windows (PowerShell)

**1. Backend**
```powershell
git clone https://github.com/Zidane-1606/chakravyuh-ai.git
cd chakravyuh-ai
python -m venv backend\venv
.\backend\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
# Edit backend\.env and add your GOOGLE_API_KEY (optional; falls back to local policy engine if unset)
cd backend
uvicorn main:app --reload
```

**2. Frontend** (in a second terminal)
```powershell
cd chakravyuh-ai\frontend
npm install
npm run dev
```

### macOS / Linux

**1. Backend**
```bash
git clone https://github.com/Zidane-1606/chakravyuh-ai.git
cd chakravyuh-ai
python3 -m venv backend/venv
source backend/venv/bin/activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
# Edit backend/.env and add your GOOGLE_API_KEY (optional; falls back to local policy engine if unset)
cd backend
uvicorn main:app --reload
```

**2. Frontend** (in a second terminal)
```bash
cd chakravyuh-ai/frontend
npm install
npm run dev
```

### Local URLs

- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **Frontend App:** http://localhost:5173

## Architecture & Testing

- **Backend:** FastAPI + WebSockets (`backend/main.py`), LangGraph workflow (`backend/agent.py`), regex PII scrubber (`backend/scrubber.py`), sandboxed simulated threat intel (`backend/threat_intel.py`), SQLite persistence (`backend/database.py`), and fictional scenarios (`backend/mock_data.py`).
- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Lucide icons, and Recharts.
- **Run backend tests** (from the repository root):
  ```powershell
  .\backend\venv\Scripts\python.exe -m backend.test_agent
  ```

## Known Limitations

- **Simulation only:** Designed strictly for local interactive demonstrations (`SIMULATION_MODE=true`, `OLOSTEP_LIVE=false` by default) rather than live telephony or audio streams.
- **Mock data & fictional identities:** All users (`Aarav Sharma`), decoy personas (`Ramesh Kulkarni`), orders (`#IND-4821`), courier brands (`SwiftDrop Logistics`, `NimbusPost`), and call scripts in `backend/mock_data.py` are synthetic.
- **Not production-ready:** Uses a local SQLite database and shared runtime keys suited for a hackathon prototype rather than multi-tenant production security or regulatory compliance.

## Team & Credits

Built by **Team Loop Lords — SVPCET, Nagpur** (Parth, Zidane, Pranal, Omprakash) for **Agentic Arena, Technex'26**.
