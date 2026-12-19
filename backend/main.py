"""FastAPI + WebSocket server for Chakravyuh AI (local + production auth ready)."""

from __future__ import annotations

import hmac
import os
from typing import Any, Dict, List, Literal, Optional

from fastapi import (
    Depends,
    FastAPI,
    Header,
    HTTPException,
    Query,
    Request,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, StrictBool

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
        list_sessions_paginated,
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
        list_sessions_paginated,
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
    allow_headers=["Content-Type", "Authorization", "X-Session-Token", "X-Admin-Key"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


# --- Auth & Authorization Helpers ---

def _get_admin_key() -> str:
    return os.getenv("ADMIN_API_KEY", "").strip()


def _is_strict_auth_mode() -> bool:
    return (
        os.getenv("REQUIRE_AUTH", "false").strip().lower() == "true"
        or os.getenv("ENVIRONMENT", "").strip().lower() == "production"
    )


def _extract_bearer(authorization: Optional[str]) -> str:
    if not authorization:
        return ""
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return ""


def _is_valid_admin(
    x_admin_key: Optional[str] = None,
    authorization: Optional[str] = None,
) -> bool:
    configured = _get_admin_key()
    if not configured:
        return False
    candidate = (x_admin_key or "").strip() or _extract_bearer(authorization)
    if not candidate:
        return False
    return hmac.compare_digest(candidate, configured)


def require_admin(
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
) -> None:
    if not _get_admin_key():
        raise HTTPException(
            status_code=403,
            detail="Admin operations require ADMIN_API_KEY to be configured",
        )
    if not _is_valid_admin(x_admin_key, authorization):
        raise HTTPException(status_code=401, detail="Invalid or missing admin credentials")


def require_admin_if_strict(
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
) -> None:
    if _is_strict_auth_mode():
        require_admin(x_admin_key=x_admin_key, authorization=authorization)


def _authorize_session(
    session_id: str,
    x_session_token: Optional[str] = None,
    x_admin_key: Optional[str] = None,
    authorization: Optional[str] = None,
) -> Dict[str, Any]:
    session = SESSIONS.get(session_id) or db_get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if _is_valid_admin(x_admin_key, authorization):
        return session

    expected_token = str(session.get("session_token", "")).strip()
    provided_token = (x_session_token or "").strip()
    if not expected_token or not provided_token:
        raise HTTPException(status_code=403, detail="Unauthorized session access")
    if not hmac.compare_digest(provided_token, expected_token):
        raise HTTPException(status_code=403, detail="Unauthorized session access")
    return session


def _sanitize_session_for_response(session: Dict[str, Any]) -> Dict[str, Any]:
    clean = dict(session)
    clean.pop("session_token", None)
    return clean


# --- Request Schemas ---

class StartSessionRequest(BaseModel):
    caller_label: str = Field(default="Caller 1")


class StartCallRequest(BaseModel):
    caller_label: str = Field(default="Caller 2")


class MessageRequest(BaseModel):
    sender: Literal["caller", "user"]
    text: str = Field(min_length=1, max_length=2000)
    call_id: Optional[str] = Field(default=None, min_length=1, max_length=64)


class BaitConsentRequest(BaseModel):
    approved: StrictBool
    call_id: Optional[str] = Field(default=None, min_length=1, max_length=64)


class ReportRequest(BaseModel):
    pass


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


# --- Public & Simulation Endpoints ---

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
        "auth_configured": bool(_get_admin_key()),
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


# --- Dashboard & Admin Endpoints ---

@app.get("/api/dashboard/stats", dependencies=[Depends(require_admin_if_strict)])
def dashboard_stats():
    return get_dashboard_stats()


@app.get("/api/sessions", dependencies=[Depends(require_admin_if_strict)])
def get_sessions(
    search: str = Query(default=""),
    tier: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    return list_sessions_paginated(
        limit=limit, offset=offset, search=search, tier=tier
    )


@app.get("/api/intel", dependencies=[Depends(require_admin_if_strict)])
def threat_intel_vault():
    return get_all_intel()


@app.get("/api/settings", dependencies=[Depends(require_admin_if_strict)])
def read_settings():
    return get_settings()


@app.put("/api/settings", dependencies=[Depends(require_admin)])
def save_settings(req: SettingsUpdateRequest):
    payload = {k: v for k, v in req.model_dump().items() if v is not None}
    return update_settings(payload)


@app.get("/api/scenarios", dependencies=[Depends(require_admin_if_strict)])
def get_scenarios():
    return {
        "builtin": DEMO_SCRIPTS,
        "custom": list_custom_scenarios(),
    }


@app.post("/api/scenarios", dependencies=[Depends(require_admin)])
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


@app.delete("/api/scenarios/{scenario_id}", dependencies=[Depends(require_admin)])
def remove_scenario(scenario_id: str):
    deleted = delete_custom_scenario(scenario_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return {"deleted": True, "id": scenario_id}


# --- Session-Scoped Endpoints ---

@app.post("/api/session/start")
def start_session(req: StartSessionRequest):
    return create_session(caller_label=req.caller_label)


@app.get("/api/session/{session_id}")
def get_single_session(
    session_id: str,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    session = _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    return _sanitize_session_for_response(session)


@app.delete("/api/session/{session_id}")
def remove_session(
    session_id: str,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    SESSIONS.pop(session_id, None)
    deleted = db_delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": True, "session_id": session_id}


@app.post("/api/session/{session_id}/call/start")
def start_new_call(
    session_id: str,
    req: StartCallRequest,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    try:
        return start_call(session_id=session_id, caller_label=req.caller_label)
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")


@app.post("/api/session/{session_id}/message")
def send_message(
    session_id: str,
    req: MessageRequest,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    try:
        return process_message(
            session_id=session_id,
            sender=req.sender,
            text=req.text,
            call_id=req.call_id,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")
    except Exception:
        raise HTTPException(status_code=500, detail="Agent processing error. Please retry.")


@app.post("/api/session/{session_id}/bait-consent")
def update_bait_consent(
    session_id: str,
    req: BaitConsentRequest,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    try:
        return set_bait_consent(
            session_id=session_id,
            approved=req.approved,
            call_id=req.call_id,
        )
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err))
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")
    except Exception:
        raise HTTPException(status_code=500, detail="Consent update error. Please retry.")


@app.get("/api/session/{session_id}/report")
def incident_report_get(
    session_id: str,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    try:
        return get_incident_report(session_id=session_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")


@app.post("/api/session/{session_id}/report")
def incident_report_post(
    session_id: str,
    req: Optional[ReportRequest] = None,
    x_session_token: Optional[str] = Header(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    _authorize_session(
        session_id,
        x_session_token=x_session_token,
        x_admin_key=x_admin_key,
        authorization=authorization,
    )
    try:
        return get_incident_report(session_id=session_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Session not found")


@app.websocket("/ws/{session_id}")
async def session_websocket(websocket: WebSocket, session_id: str):
    token = websocket.query_params.get("token") or websocket.headers.get("x-session-token")
    admin_key = websocket.headers.get("x-admin-key")
    auth_header = websocket.headers.get("authorization")

    try:
        _authorize_session(
            session_id,
            x_session_token=token,
            x_admin_key=admin_key,
            authorization=auth_header,
        )
    except HTTPException:
        await websocket.close(code=1008)
        return

    await websocket.accept()
    try:
        while True:
            payload = await websocket.receive_json()
            if not isinstance(payload, dict):
                await websocket.send_json({"error": "Invalid JSON payload"})
                continue

            action = payload.get("action")
            if not isinstance(action, str) or action not in {"message", "bait_consent"}:
                await websocket.send_json(
                    {"error": "Unsupported action. Must be 'message' or 'bait_consent'."}
                )
                continue

            raw_call_id = payload.get("call_id")
            if raw_call_id is not None:
                if not isinstance(raw_call_id, str) or not (1 <= len(raw_call_id.strip()) <= 64):
                    await websocket.send_json(
                        {"error": "Invalid call_id. Must be a non-empty string (max 64 chars)."}
                    )
                    continue
                call_id = raw_call_id.strip()
            else:
                call_id = None

            if action == "message":
                sender = payload.get("sender")
                if not isinstance(sender, str) or sender not in {"caller", "user"}:
                    await websocket.send_json(
                        {"error": "Invalid sender. Must be 'caller' or 'user'."}
                    )
                    continue

                raw_text = payload.get("text")
                if not isinstance(raw_text, str):
                    await websocket.send_json(
                        {"error": "Invalid text. Must be a string."}
                    )
                    continue
                text = raw_text.strip()
                if not text:
                    await websocket.send_json({"error": "Empty message"})
                    continue
                if len(text) > 2000:
                    await websocket.send_json(
                        {"error": "Message too long. Maximum 2000 characters allowed."}
                    )
                    continue

                try:
                    result = process_message(
                        session_id=session_id,
                        sender=sender,
                        text=text,
                        call_id=call_id,
                    )
                except KeyError:
                    await websocket.send_json({"error": "Unknown call_id or session_id"})
                    continue
                await websocket.send_json(result)

            elif action == "bait_consent":
                approved = payload.get("approved")
                if type(approved) is not bool:
                    await websocket.send_json(
                        {
                            "error": "Invalid consent payload. 'approved' must be a JSON boolean."
                        }
                    )
                    continue
                try:
                    result = set_bait_consent(
                        session_id=session_id,
                        approved=approved,
                        call_id=call_id,
                    )
                except KeyError:
                    await websocket.send_json({"error": "Unknown call_id or session_id"})
                    continue
                await websocket.send_json(result)

    except WebSocketDisconnect:
        return
    except KeyError:
        await websocket.send_json({"error": "Session not found"})
        await websocket.close()
    except Exception:
        await websocket.send_json({"error": "Realtime stream error"})
        await websocket.close()
