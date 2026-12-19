from backend.agent import create_session, process_message, set_bait_consent
from backend.mock_data import DEMO_SCRIPTS

print("=== CALLER 1 (SCAMMER) ===")
s1 = create_session("Caller 1")["session_id"]
for text in DEMO_SCRIPTS["Caller 1"]["turns"][:4]:
    r = process_message(s1, "caller", text)
    print(
        f"T{r['turn']} | Score: {r['risk_score']} | Tier: {r['defense_tier']} "
        f"| ConsentReq: {r['require_bait_consent']} | IOCs: {r['extracted_iocs']}"
    )

b = set_bait_consent(s1, True)
print(f"BAIT APPROVED -> {b['defense_tier']} | Reply: {b['bait_reply']}")

print("\n=== CALLER 2 (GENUINE) ===")
s2 = create_session("Caller 2")["session_id"]
for text in DEMO_SCRIPTS["Caller 2"]["turns"]:
    r = process_message(s2, "caller", text)
    print(f"T{r['turn']} | Score: {r['risk_score']} | Tier: {r['defense_tier']}")