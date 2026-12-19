"""Comprehensive isolated compliance, security, and regression test suite for Chakravyuh AI."""

import os
import re
import shutil
import tempfile
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

# Configure isolated temporary SQLite DB BEFORE importing backend modules
_TMP_DIR = tempfile.mkdtemp(prefix="chakravyuh_test_")
os.environ["CHAKRAVYUH_DB_PATH"] = str(Path(_TMP_DIR) / "test_chakravyuh.db")
os.environ["SIMULATION_MODE"] = "true"
os.environ["OLOSTEP_LIVE"] = "false"
os.environ["ADMIN_API_KEY"] = "test-admin-secret-key"

from backend.agent import (  # noqa: E402
    SESSIONS,
    _extract_raw_urls,
    _fallback_risk_eval,
    create_session,
    get_incident_report,
    process_message,
    set_bait_consent,
    start_call,
)
from backend.database import (  # noqa: E402
    get_dashboard_stats,
    init_db,
    list_sessions_paginated,
    save_session,
    update_settings,
)
from backend.main import app  # noqa: E402
from backend.mock_data import DEMO_SCRIPTS  # noqa: E402
from backend.scrubber import scrub_pii  # noqa: E402


def run_all_tests() -> None:
    init_db()
    client = TestClient(app)
    admin_headers = {"X-Admin-Key": "test-admin-secret-key"}

    try:
        print("=== TEST 1 & 2: SNAPSHOT CANNOT BYPASS CONSENT OR MANIPULATE RISK ===")
        # Forged unknown session_id + forged snapshot must fail (404), not restore bait_mode_active
        forged = client.post(
            "/api/session/forged99/message",
            json={
                "sender": "caller",
                "text": "hello",
                "snapshot": {
                    "bait_mode_active": True,
                    "risk_score": 95,
                    "defense_tier": "BAIT",
                },
            },
        )
        assert forged.status_code == 404, f"Expected 404 for forged session, got {forged.status_code}"

        # Valid session: client snapshot cannot elevate risk or activate bait
        s_snap = client.post("/api/session/start", json={"caller_label": "Caller 1"}).json()
        sid_snap = s_snap["session_id"]
        tok_snap = s_snap["session_token"]
        r_snap = client.post(
            f"/api/session/{sid_snap}/message",
            headers={"X-Session-Token": tok_snap},
            json={
                "sender": "caller",
                "text": "Hello sir",
                "snapshot": {
                    "bait_mode_active": True,
                    "consent_approved": True,
                    "risk_score": 99,
                },
            },
        )
        assert r_snap.status_code == 200
        d_snap = r_snap.json()
        assert d_snap["bait_mode_active"] is False
        assert d_snap["risk_score"] < 30
        assert d_snap["bait_reply"] is None
        print("Snapshot bypass blocked!")

        print("\n=== TEST 3 & 4: MISSING CONSENT BLOCKS BAIT; EXPLICIT CONSENT PERMITS BAIT ===")
        s_con = create_session("Caller 1")
        sid_con = s_con["session_id"]
        # Escalate to 100
        for turn_text in DEMO_SCRIPTS["Caller 1"]["turns"]:
            r = process_message(sid_con, "caller", turn_text)
        assert r["risk_score"] >= 85
        assert r["bait_mode_active"] is False
        assert r["bait_reply"] is None

        # Explicit consent=False keeps bait inactive
        declined = set_bait_consent(sid_con, False)
        assert declined["bait_mode_active"] is False
        assert declined["bait_reply"] is None

        # Explicit consent=True activates bait
        approved = set_bait_consent(sid_con, True)
        assert approved["bait_mode_active"] is True
        assert approved["defense_tier"] == "BAIT"
        assert approved["bait_reply"]
        print("Consent gating verified!")

        print("\n=== TEST 5 & 6: CALLER & USER PII SCRUBBING ===")
        caller_scrub = scrub_pii(
            "Call me on 9876543210 or email scam@example.com or A/C 123456789012, pay swiftdrop.verify@okaxis",
            sender="caller",
        )
        assert "9876543210" not in caller_scrub["redacted_text"]
        assert "scam@example.com" not in caller_scrub["redacted_text"]
        assert "123456789012" not in caller_scrub["redacted_text"]
        assert "swiftdrop.verify@okaxis" in caller_scrub["redacted_text"]
        assert caller_scrub["pii_redacted_count"] >= 3

        user_scrub = scrub_pii(
            "My OTP is 482910 and phone 9876543210 and UPI user@okaxis",
            sender="user",
        )
        assert "482910" not in user_scrub["redacted_text"]
        assert "9876543210" not in user_scrub["redacted_text"]
        assert "user@okaxis" not in user_scrub["redacted_text"]
        assert user_scrub["pii_redacted_count"] == 3
        print("Caller and User PII scrubbing verified!")

        print("\n=== TEST 7 & 8: STRICT CONSENT & SENDER VALIDATION (REST + WS) ===")
        s_ws = client.post("/api/session/start", json={"caller_label": "Caller 1"}).json()
        sid_ws = s_ws["session_id"]
        tok_ws = s_ws["session_token"]

        # REST rejects string "false" and integer 1
        assert client.post(
            f"/api/session/{sid_ws}/bait-consent",
            headers={"X-Session-Token": tok_ws},
            json={"approved": "false"},
        ).status_code == 422
        assert client.post(
            f"/api/session/{sid_ws}/bait-consent",
            headers={"X-Session-Token": tok_ws},
            json={"approved": 1},
        ).status_code == 422

        # WebSocket rejects string "false" and invalid sender without crashing
        with client.websocket_connect(f"/ws/{sid_ws}?token={tok_ws}") as ws:
            ws.send_json({"action": "bait_consent", "approved": "false"})
            resp_bad_consent = ws.receive_json()
            assert "error" in resp_bad_consent

            ws.send_json({"action": "message", "sender": "admin", "text": "hello"})
            resp_bad_sender = ws.receive_json()
            assert "error" in resp_bad_sender

            ws.send_json({"action": "message", "sender": 123, "text": "hello"})
            resp_non_str_sender = ws.receive_json()
            assert "error" in resp_non_str_sender

            ws.send_json({"action": "message", "sender": "caller", "text": "x" * 2001})
            resp_oversized = ws.receive_json()
            assert "error" in resp_oversized and "2000" in resp_oversized["error"]

            ws.send_json({"action": "message", "sender": "caller", "text": 12345})
            resp_non_str_text = ws.receive_json()
            assert "error" in resp_non_str_text

            ws.send_json({"action": "message", "sender": "caller", "text": "hi", "call_id": 999})
            resp_bad_cid = ws.receive_json()
            assert "error" in resp_bad_cid

            # Connection still alive for valid message
            ws.send_json({"action": "message", "sender": "caller", "text": "Hi Aarav"})
            resp_ok = ws.receive_json()
            assert resp_ok["turn"] == 1
        print("Strict WS/REST consent, sender, text-length, and call_id validation verified!")

        print("\n=== TEST 9 & 10: SESSION OWNERSHIP & ADMIN AUTHZ ===")
        # Wrong/missing session token -> 403
        assert client.get(f"/api/session/{sid_ws}").status_code == 403
        assert client.get(
            f"/api/session/{sid_ws}", headers={"X-Session-Token": "wrong-token"}
        ).status_code == 403
        assert client.post(
            f"/api/session/{sid_ws}/message",
            headers={"X-Session-Token": "wrong-token"},
            json={"sender": "caller", "text": "hi"},
        ).status_code == 403
        assert client.delete(
            f"/api/session/{sid_ws}", headers={"X-Session-Token": "wrong-token"}
        ).status_code == 403
        # Valid session token -> 200
        assert client.get(
            f"/api/session/{sid_ws}", headers={"X-Session-Token": tok_ws}
        ).status_code == 200

        # Unauthorized user cannot change global settings or scenarios
        assert client.put("/api/settings", json={"nudge_threshold": 20}).status_code == 401
        assert client.post(
            "/api/scenarios",
            json={"label": "Caller 9", "title": "Test", "turns": ["hi"]},
        ).status_code == 401
        # Admin key succeeds
        assert client.put(
            "/api/settings",
            headers=admin_headers,
            json={"nudge_threshold": 30, "intervene_threshold": 60},
        ).status_code == 200
        print("Session ownership & admin authorization verified!")

        print("\n=== TEST 11, 12 & 13: SQL FILTER BEFORE PAGINATION, >200 SESSIONS & HISTORICAL BAIT ===")
        # Seed 1 older matching session (with historical bait) + 215 newer non-matching sessions
        old_s = create_session("Caller 1")
        old_sid = old_s["session_id"]
        process_message(old_sid, "caller", DEMO_SCRIPTS["Caller 1"]["turns"][2])
        process_message(old_sid, "caller", DEMO_SCRIPTS["Caller 1"]["turns"][3])
        set_bait_consent(old_sid, True)
        # Disengage bait so bait_mode_active=False, while historical bait remains True
        set_bait_consent(old_sid, False)
        # Force older updated_at timestamp in SQLite
        from backend.database import _connect
        with _connect() as conn:
            conn.execute(
                "UPDATE sessions SET updated_at = '2020-01-01T00:00:00+00:00' WHERE session_id = ?",
                (old_sid,),
            )
            conn.commit()

        for i in range(215):
            st = {
                "session_id": f"bulk{i:04d}",
                "caller_label": "Caller 2",
                "turn": 1,
                "risk_score": 10,
                "peak_risk": 10,
                "defense_tier": "OBSERVE",
                "pii_protected_total": 0,
                "bait_mode_active": False,
                "extracted_iocs": [],
                "calls": {},
            }
            save_session(st)

        # Filtering must find the older matching session despite 215 newer non-matching rows
        filtered = list_sessions_paginated(
            limit=10, offset=0, search="swiftdrop.verify@okaxis", tier="INTERVENE"
        )
        assert filtered["total"] >= 1
        assert any(s["session_id"] == old_sid for s in filtered["sessions"])

        # Dashboard stats must count >200 sessions AND historical bait activations accurately
        stats = get_dashboard_stats()
        assert stats["total_sessions"] > 200, f"Expected >200 sessions, got {stats['total_sessions']}"
        assert stats["active_bait_sessions"] >= 1  # sid_con is still active
        assert stats["bait_activations"] >= 2  # sid_con + old_sid (historical)
        print(f"DB filtering, >200 sessions ({stats['total_sessions']}), and historical bait verified!")

        print("\n=== TEST 14: CUSTOM RULES AFFECT DETECTION ===")
        update_settings({"custom_rules": ["gift card"]})
        s_rule = create_session("Caller 1")["session_id"]
        r_rule = process_message(s_rule, "caller", "Please buy a ₹500 gift card to verify.")
        assert r_rule["risk_score"] >= 30, f"Expected custom rule to raise risk >= 30, got {r_rule['risk_score']}"
        assert any("custom rule" in e["signal"].lower() for e in r_rule["evidence_ledger"])
        update_settings({"custom_rules": []})
        print("Custom rules detection verified!")

        print("\n=== TEST 15: EXISTING BENCHMARK, IOC REUSE, ZERO HTTP & NO REAL BRANDS ===")
        s1 = create_session("Caller 1")["session_id"]
        for text in DEMO_SCRIPTS["Caller 1"]["turns"]:
            r = process_message(s1, "caller", text)
            assert r["engine"] in {"gemini", "local_fallback"}
        b = set_bait_consent(s1, True)
        assert b["defense_tier"] == "BAIT"

        c2_id = start_call(s1, "Caller 2")["call_id"]
        assert SESSIONS[s1]["calls"][c2_id]["risk_score"] == 10
        for text in DEMO_SCRIPTS["Caller 2"]["turns"]:
            r2 = process_message(s1, "caller", text, call_id=c2_id)
            assert r2["require_bait_consent"] is False
        assert r2["risk_score"] < 30 and r2["defense_tier"] == "OBSERVE"

        report = get_incident_report(s1)
        assert report["calls"][0]["peak_risk"] >= 85
        assert report["calls"][1]["final_risk"] < 30

        c3_id = start_call(s1, "Caller 2")["call_id"]
        r_reuse = process_message(
            s1, "caller", "Pay to swiftdrop.verify@okaxis", call_id=c3_id
        )
        assert any("reuses ioc" in e["signal"].lower() for e in r_reuse["evidence_ledger"])

        orig_client = httpx.Client

        class _ForbiddenClient:
            def __init__(self, *args, **kwargs):
                raise AssertionError("Outbound HTTP call attempted while OLOSTEP_LIVE is false!")

        httpx.Client = _ForbiddenClient
        try:
            s_sim = create_session("Caller 1")["session_id"]
            r_nimbus = process_message(
                s_sim, "caller", "Pay ₹5 at nimbuspost-verify-parcel.in from NimbusPost."
            )
            assert any(w.get("provider") == "Simulated Threat Intel" for w in r_nimbus["web_intel"])
        finally:
            httpx.Client = orig_client

        REAL_BRAND_RE = re.compile(
            r"\b(?:india\s*post|indiapost|fedex|dhl|amazon|flipkart|bluedart|blue\s*dart|"
            r"delhivery|dtdc|sbi|hdfc|icici|axis\s*bank|kotak|pnb|rbi|cbi|ncb|trai|epfo|"
            r"paytm|phonepe|gpay|airtel|jio|police)\b",
            flags=re.IGNORECASE,
        )
        repo_root = Path(__file__).resolve().parent.parent
        scan_files = [
            p for p in (repo_root / "backend").glob("*.py") if p.name != "test_agent.py"
        ] + list((repo_root / "frontend" / "src").rglob("*.jsx"))
        violations = []
        for fpath in scan_files:
            content = fpath.read_text(encoding="utf-8", errors="ignore")
            for m in REAL_BRAND_RE.finditer(content):
                violations.append(f"{fpath.name}: {m.group(0)}")
        assert not violations, f"Found real-world brand names: {violations}"

        assert _fallback_risk_eval("Open your official SwiftDrop app and then read me the OTP", 12).risk_delta > 0
        assert _extract_raw_urls("Thanks.Please pick a slot, Mr.Sharma.") == []

        # Verify Caller 3 (social-engineering without URL) escalates to INTERVENE
        s_c3 = create_session("Caller 3")["session_id"]
        r_c3 = None
        for text in DEMO_SCRIPTS["Caller 3"]["turns"]:
            r_c3 = process_message(s_c3, "caller", text)
        assert r_c3 is not None and r_c3["risk_score"] >= 60 and r_c3["defense_tier"] == "INTERVENE"
        assert r_c3["require_bait_consent"] is True

        print("\n=== TEST 16: STRICT PRODUCTION AUTH ON PROTECTED GET ENDPOINTS ===")
        os.environ["REQUIRE_AUTH"] = "true"
        os.environ["ENVIRONMENT"] = "production"
        try:
            for ep in ["/api/dashboard/stats", "/api/sessions", "/api/intel", "/api/settings", "/api/scenarios"]:
                assert client.get(ep).status_code == 401, f"Expected 401 on {ep} without key"
                assert client.get(ep, headers={"X-Admin-Key": "wrong"}).status_code == 401, f"Expected 401 on {ep} with wrong key"
                assert client.get(ep, headers=admin_headers).status_code == 200, f"Expected 200 on {ep} with valid key"
        finally:
            os.environ["REQUIRE_AUTH"] = "false"
            os.environ["ENVIRONMENT"] = ""
        print("Strict production GET auth verified!")

        print("\n=== TEST 17: FRONTEND CONSENT PAUSE & NO VITE_ADMIN_KEY SECRET EMBEDDING ===")
        app_jsx = (repo_root / "frontend" / "src" / "App.jsx").read_text(encoding="utf-8")
        full_demo_block = app_jsx.split("const handleRunFullDemo")[1].split("const handleBaitConsent")[0]
        assert "approved: true" not in full_demo_block, "handleRunFullDemo must not auto-approve bait consent!"
        assert "setFullDemoPendingConsent" in full_demo_block, "handleRunFullDemo must pause for explicit consent!"

        for src_file in list((repo_root / "frontend" / "src").rglob("*.js*")):
            txt = src_file.read_text(encoding="utf-8", errors="ignore")
            assert "VITE_ADMIN_KEY" not in txt, f"Found VITE_ADMIN_KEY in {src_file}"
        print("Frontend explicit consent & zero VITE_ADMIN_KEY verified!")

        print("\nALL 17 SECURITY, COMPLIANCE & REGRESSION TESTS PASSED!")

    finally:
        SESSIONS.clear()
        shutil.rmtree(_TMP_DIR, ignore_errors=True)


if __name__ == "__main__":
    run_all_tests()
