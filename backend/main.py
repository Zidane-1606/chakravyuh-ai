"""FastAPI + WebSocket server for Chakravyuh AI (local + Vercel serverless ready)."""

from __future__ import annotations

import os
from typing import Any, Dict, List, Literal, Optional

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

try:
    from backend.agent import (
        SESSIONS,
        create_session,
        get_incident_report,
        process_message,
        set_bait_consent,
        start_call,
    )
    from backend.threat_intel import is_olostep_live, is_simulation_mode
    from backend.database import (
        create_custom_scenario,
        delete_custom_scenario,
        delete_session as db_delete_session,
        get_all_intel,
        get_dashboard_stats,
        get_session as db_get_session,
        get_settings,
        init_db,
        list_custom_scenarios,
        list_sessions,
        update_settings,
    )
    from backend.mock_data import DEMO_SCRIPTS, get_order_context
except ImportError:
    from agent import (
        SESSIONS,
        create_session,
        get_incident_report,
        process_message,
        set_bait_consent,
        start_call,
    )
    from threat_intel import is_olostep_live, is_simulation_mode
    from database import (
        create_custom_scenario,
        delete_custom_scenario,
        delete_session as db_delete_session,
        get_all_intel,
        get_dashboard_stats,
        get_session as db_get_session,
        get_settings,
        init_db,
        list_custom_scenarios,
        list_sessions,
        update_settings,
    )
    from mock_data import DEMO_SCRIPTS, get_order_context

init_db()

app = FastAPI(title="Chakravyuh AI Backend", version="1.0.0")

_DEFAULT_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
_EXTRA_ORIGINS = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_DEFAULT_ORIGINS + _EXTRA_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


class StartSessionRequest(BaseModel):
    caller_label: str = Field(default="Caller 1")


class StartCallRequest(BaseModel):
    caller_label: str = Field(default="Caller 2")
    snapshot: Optional[Dict[str, Any]] = None


class MessageRequest(BaseModel):
    sender: Literal["caller", "user"]
    text: str = Field(min_length=1, max_length=2000)
    call_id: Optional[str] = None
    snapshot: Optional[Dict[str, Any]] = None


class BaitConsentRequest(BaseModel):
    approved: bool
    call_id: Optional[str] = None
    snapshot: Optional[Dict[str, Any]] = None


class ReportRequest(BaseModel):
    snapshot: Optional[Dict[str, Any]] = None


class SettingsUpdateRequest(BaseModel):
    nudge_threshold: Optional[int] = Field(default=None, ge=10, le=55)
    intervene_threshold: Optional[int] = Field(default=None, ge=20, le=90)
    pii_scrubber_enabled: Optional[bool] = None
    web_intel_enabled: Optional[bool] = None
    auto_bait_prompt: Optional[bool] = None
    custom_rules: Optional[List[str]] = None


class CreateScenarioRequest(BaseModel):
    label: str = Field(min_length=2, max_length=40)
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=300)
    turns: List[str] = Field(min_length=1, max_length=10)


@app.get("/")
def root():
    return {"status": "ok", "service": "Chakravyuh AI API"}


@app.get("/api/health")
def health_check():
    sim_mode = is_simulation_mode()
    live_intel = is_olostep_live()
    gemini_ok = bool(
        os.getenv("GOOGLE_API_KEY", "").strip()
        or os.getenv("GOOGLE_API_KEYS", "").strip()
    )
    return {
        "status": "ok",
        "service": "Chakravyuh AI",
        "simulation_mode": sim_mode,
        "live_intel": live_intel,
        "integrations": {
            "olostep": live_intel,
            "gemini": gemini_ok,
            "sqlite": True,
        },
    }


@app.get("/api/demo-scripts")
def demo_scripts():
    scripts = dict(DEMO_SCRIPTS)
    for sc in list_custom_scenarios():
        scripts[sc["label"]] = {
            "id": sc["id"],
            "title": sc["title"],
            "description": sc["description"],
            "turns": sc["turns"],
            "is_custom": True,
        }
    return {
        "order_context": get_order_context(),
        "scripts": scripts,
    }


@app.get("/api/dashboard/stats")
def dashboard_stats():
    return get_dashboard_stats()


@app.get("/api/sessions")
def get_sessions(
    search: str = Query(default=""),
    tier: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
):
    return {"sessions": list_sessions(limit=limit, search=search, tier=tier)}


@app.get("/api/session/{session_id}")
def get_single_session(session_id: str):
    session = SESSIONS.get(session_id) or db_get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@app.delete("/api/session/{session_id}")
def remove_session(session_id: str):
    SESSIONS.pop(session_id, None)
    deleted = db_delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": True, "session_id": session_id}


@app.get("/api/intel")
def threat_intel_vault():
    return get_all_intel()


@app.get("/api/settings")
def read_settings():
    return get_settings()


@app.put("/api/settings")
def save_settings(req: SettingsUpdateRequest):
    payload = {k: v for k, v in req.model_dump().items() if v is not None}
    return update_settings(payload)


@app.get("/api/scenarios")
def get_scenarios():
    return {
        "builtin": DEMO_SCRIPTS,
        "custom": list_custom_scenarios(),
    }


@app.post("/api/scenarios")
def add_scenario(req: CreateScenarioRequest):
    if req.label.strip() in {"Caller 1", "Caller 2"}:
        raise HTTPException(
            status_code=400,
            detail="Cannot overwrite built-in Caller 1 or Caller 2 labels",
        )
    return create_custom_scenario(
        label=req.label,
        title=req.title,
        description=req.description,
        turns=req.turns,
    )


@app.delete("/api/scenarios/{scenario_id}")
def remove_scenario(scenario_id: str):
    deleted = delete_custom_scenario(scenario_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return {"deleted": True, "id": scenario_id}


@app.post("/api/session/start")
def start_session(req: StartSessionRequest):
    return create_session(caller_label=req.caller_label)


@app.post("/api/session/{session_id}/call/start")
def start_new_call(session_id: str, req: StartCallRequest):
    try:
        return start_call(
            session_id=session_id,
            caller_label=req.caller_label,
            snapshot=req.snapshot,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")


@app.post("/api/session/{session_id}/message")
def send_message(session_id: str, req: MessageRequest):
    try:
        return process_message(
            session_id=session_id,
            sender=req.sender,
            text=req.text,
            snapshot=req.snapshot,
            call_id=req.call_id,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")
    except Exception:
        raise HTTPException(status_code=500, detail="Agent processing error. Please retry.")


@app.post("/api/session/{session_id}/bait-consent")
def update_bait_consent(session_id: str, req: BaitConsentRequest):
    try:
        return set_bait_consent(
            session_id=session_id,
            approved=req.approved,
            snapshot=req.snapshot,
            call_id=req.call_id,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")
    except Exception:
        raise HTTPException(status_code=500, detail="Consent update error. Please retry.")


@app.get("/api/session/{session_id}/report")
def incident_report_get(session_id: str):
    try:
        return get_incident_report(session_id=session_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")


@app.post("/api/session/{session_id}/report")
def incident_report_post(session_id: str, req: ReportRequest):
    try:
        return get_incident_report(session_id=session_id, snapshot=req.snapshot)
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")


@app.websocket("/ws/{session_id}")
async def session_websocket(websocket: WebSocket, session_id: str):
    await websocket.accept()
    try:
        while True:
            payload = await websocket.receive_json()
            action = payload.get("action", "message")
            snapshot = payload.get("snapshot")
            call_id = payload.get("call_id")

            if action == "message":
                sender = payload.get("sender", "caller")
                text = str(payload.get("text", "")).strip()
                if not text:
                    await websocket.send_json({"error": "Empty message"})
                    continue
                result = process_message(
                    session_id=session_id,
                    sender=sender,
                    text=text,
                    snapshot=snapshot,
                    call_id=call_id,
                )
                await websocket.send_json(result)

            elif action == "bait_consent":
                approved = bool(payload.get("approved", False))
                result = set_bait_consent(
                    session_id=session_id,
                    approved=approved,
                    snapshot=snapshot,
                    call_id=call_id,
                )
                await websocket.send_json(result)

            else:
                await websocket.send_json({"error": "Unsupported action"})

    except WebSocketDisconnect:
        return
    except KeyError:
        await websocket.send_json({"error": "Session not found"})
        await websocket.close()
    except Exception:
        await websocket.send_json({"error": "Realtime stream error"})
        await websocket.close()