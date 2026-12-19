import os
import re
from pathlib import Path

import httpx

from backend.agent import (
    _extract_raw_urls,
    _fallback_risk_eval,
    create_session,
    get_incident_report,
    process_message,
    set_bait_consent,
    start_call,
)
from backend.mock_data import DEMO_SCRIPTS

print("=== TEST 1 & 2: SAME SESSION MULTI-CALL ISOLATION (CALLER 1 -> CALLER 2) ===")
s1 = create_session("Caller 1")["session_id"]
for text in DEMO_SCRIPTS["Caller 1"]["turns"]:
    r = process_message(s1, "caller", text)
    assert r["engine"] in {"gemini", "local_fallback"}
    print(
        f"Call 1 T{r['turn']} | Score: {r['risk_score']} | Tier: {r['defense_tier']} "
        f"| Engine: {r['engine']} | IOCs: {r['extracted_iocs']}"
    )

b = set_bait_consent(s1, True)
print(f"BAIT APPROVED -> {b['defense_tier']} | Reply: {b['bait_reply']}")
assert b["defense_tier"] == "BAIT"
assert b["bait_mode_active"] is True

# Start Caller 2 in the SAME session
c2_info = start_call(s1, "Caller 2")
c2_id = c2_info["call_id"]
print(f"\nStarted {c2_id} in same session {s1}")
# Test 2: New call starts at risk 10, not Caller 1's score
from backend.agent import SESSIONS
assert SESSIONS[s1]["calls"][c2_id]["risk_score"] == 10, "New call must start at risk 10"

r2 = None
for text in DEMO_SCRIPTS["Caller 2"]["turns"]:
    r2 = process_message(s1, "caller", text, call_id=c2_id)
    assert r2["require_bait_consent"] is False, (
        f"Caller 2 should never trigger consent request, got {r2}"
    )
    print(
        f"Call 2 T{r2['turn']} | Score: {r2['risk_score']} | Tier: {r2['defense_tier']} "
        f"| ConsentReq: {r2['require_bait_consent']}"
    )

assert r2 is not None and r2["risk_score"] < 30 and r2["defense_tier"] == "OBSERVE"

report = get_incident_report(s1)
assert len(report["calls"]) == 2
assert report["calls"][0]["peak_risk"] >= 85, f"Expected Call 1 peak >= 85, got {report['calls'][0]['peak_risk']}"
assert report["calls"][1]["final_risk"] < 30

print("\n=== TEST 3: IOC REUSE ACROSS CALLS IN SAME SESSION ===")
c3_info = start_call(s1, "Caller 2")
c3_id = c3_info["call_id"]
r_reuse = process_message(
    s1,
    "caller",
    "Please send ₹5 to swiftdrop.verify@okaxis to confirm.",
    call_id=c3_id,
)
print(f"Reuse IOC -> Score: {r_reuse['risk_score']} | Ledger: {r_reuse['evidence_ledger'][-1]}")
assert r_reuse["risk_score"] > 10
assert any("reuses ioc" in e["signal"].lower() for e in r_reuse["evidence_ledger"])

print("\n=== TEST 4: ZERO OUTBOUND HTTP REQUESTS IN SIMULATION MODE ===")
orig_client = httpx.Client

class _ForbiddenClient:
    def __init__(self, *args, **kwargs):
        raise AssertionError("Outbound HTTP call attempted while OLOSTEP_LIVE is false!")

os.environ["SIMULATION_MODE"] = "true"
os.environ["OLOSTEP_LIVE"] = "false"
httpx.Client = _ForbiddenClient
try:
    s_sim = create_session("Caller 1")["session_id"]
    for text in DEMO_SCRIPTS["Caller 1"]["turns"]:
        process_message(s_sim, "caller", text)
    # Also test simulated threat intel on NimbusPost URL
    r_nimbus = process_message(
        s_sim,
        "caller",
        "Pay ₹5 at nimbuspost-verify-parcel.in from NimbusPost.",
    )
    assert any(w.get("provider") == "Simulated Threat Intel" for w in r_nimbus["web_intel"])
    assert all(w.get("mode") == "simulated" for w in r_nimbus["web_intel"])
    print("Zero outbound HTTP calls verified!")
finally:
    httpx.Client = orig_client

print("\n=== TEST 5: GREP CHECK FOR ZERO REAL-WORLD BRAND NAMES ===")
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
print("Zero real-world brand names found in backend/ and frontend/src/!")

print("\n=== REGRESSION CHECKS (BAIT DECAY, DECOY, FALLBACK, URL) ===")
s_decoy = create_session("Caller 1")["session_id"]
for text in DEMO_SCRIPTS["Caller 1"]["turns"]:
    process_message(s_decoy, "caller", text)
b_decoy = set_bait_consent(s_decoy, True)
bait_replies = [b_decoy["bait_reply"] or ""]
last_r = b_decoy
for filler in ["hi", "how are you", "what is your name", "where are you from"]:
    last_r = process_message(s_decoy, "caller", filler)
    if last_r["bait_reply"]:
        bait_replies.append(last_r["bait_reply"])
assert last_r["risk_score"] < 60
assert last_r["bait_mode_active"] is False
assert last_r["bait_auto_disengaged"] is True
for rep in bait_replies:
    assert "aarav" not in rep.lower() and "nagpur" not in rep.lower() and "delhi" not in rep.lower()

otp_trap = _fallback_risk_eval("Open your official SwiftDrop app and then read me the OTP", 12)
assert otp_trap.risk_delta > 0
assert _extract_raw_urls("Thanks.Please pick a slot, Mr.Sharma.") == []

print("\nALL COMPLIANCE & REGRESSION TESTS PASSED!")
