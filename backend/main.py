"""FastAPI + WebSocket server for Chakravyuh AI (local + Vercel serverless ready)."""

from __future__ import annotations

from typing import Any, Dict, Literal, Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

try:
    from backend.agent import (
        create_session,
        get_incident_report,
        process_message,
        set_bait_consent,
    )
    from backend.mock_data import DEMO_SCRIPTS, get_order_context
except ImportError:
    from agent import (
        create_session,
        get_incident_report,
        process_message,
        set_bait_consent,
    )
    from mock_data import DEMO_SCRIPTS, get_order_context

app = FastAPI(title="Chakravyuh AI Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class StartSessionRequest(BaseModel):
    caller_label: str = Field(default="Caller 1")


class MessageRequest(BaseModel):
    sender: Literal["caller", "user"]
    text: str = Field(min_length=1, max_length=2000)
    snapshot: Optional[Dict[str, Any]] = None


class BaitConsentRequest(BaseModel):
    approved: bool
    snapshot: Optional[Dict[str, Any]] = None


class ReportRequest(BaseModel):
    snapshot: Optional[Dict[str, Any]] = None


@app.get("/")
def root():
    return {"status": "ok", "service": "Chakravyuh AI API"}


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "Chakravyuh AI"}


@app.get("/api/demo-scripts")
def demo_scripts():
    return {
        "order_context": get_order_context(),
        "scripts": DEMO_SCRIPTS,
    }


@app.post("/api/session/start")
def start_session(req: StartSessionRequest):
    return create_session(caller_label=req.caller_label)


@app.post("/api/session/{session_id}/message")
def send_message(session_id: str, req: MessageRequest):
    try:
        return process_message(
            session_id=session_id,
            sender=req.sender,
            text=req.text,
            snapshot=req.snapshot,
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
                )
                await websocket.send_json(result)

            elif action == "bait_consent":
                approved = bool(payload.get("approved", False))
                result = set_bait_consent(
                    session_id=session_id,
                    approved=approved,
                    snapshot=snapshot,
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