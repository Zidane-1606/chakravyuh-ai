"""Stateful LangGraph defensive agent for Chakravyuh AI with multi-call isolation & simulated intel."""

from __future__ import annotations

import os
import re
import secrets
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, TypedDict

from dotenv import load_dotenv
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.graph import END, StateGraph
from pydantic import BaseModel, Field

try:
    from backend.database import get_session as db_get_session
    from backend.database import get_settings as db_get_settings
    from backend.database import save_session as db_save_session
    from backend.mock_data import BAIT_DECOY_PERSONA, FICTIONAL_USER, get_order_context
    from backend.scrubber import scrub_pii
    from backend.threat_intel import sandbox_inspect_url, verify_live_scam_policy
except ImportError:
    from database import get_session as db_get_session
    from database import get_settings as db_get_settings
    from database import save_session as db_save_session
    from mock_data import BAIT_DECOY_PERSONA, FICTIONAL_USER, get_order_context
    from scrubber import scrub_pii
    from threat_intel import sandbox_inspect_url, verify_live_scam_policy

load_dotenv(Path(__file__).resolve().parent / ".env")

IOC_URL_RE = re.compile(
    r"\b(?:https?://)?(?:www\.)?[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:/[^\s]*)?\b"
)
KNOWN_TLDS = {
    "in", "com", "net", "org", "xyz", "top", "info", "co",
    "live", "online", "site", "link", "cc", "shop", "app", "me",
}
IOC_UPI_RE = re.compile(r"\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}\b")
IOC_PHONE_RE = re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)")


class RiskEvalOutput(BaseModel):
    risk_delta: int = Field(
        description=(
            "Change in risk score for this turn (-40 to +45). "
            "Use POSITIVE values for urgency, payment/₹5 UPI asks, third-party links, "
            "OTP/PIN/KYC pressure, or policy violations. "
            "Use NEGATIVE values when the caller actively de-escalates, confirms NO payment/OTP "
            "is needed, and directs the user to the official app, or sends benign filler when risk >= 30."
        )
    )
    signal: str = Field(description="Short, concrete 4-10 word forensic label for this turn.")
    quote: str = Field(description="Short verbatim phrase (max 15 words) from the message supporting this signal.")
    nudge_message: Optional[str] = Field(
        default=None,
        description="Private 1-sentence safety tip for Aarav if risk is >= 30; otherwise null.",
    )
    safe_reply_chips: List[str] = Field(
        default_factory=list,
        description="Exactly 2 short, safe clickable replies for Aarav if risk >= 30; otherwise empty list.",
    )
    extracted_iocs: List[str] = Field(
        default_factory=list,
        description="Any suspicious URLs, UPI handles, phone numbers, or scam tactics mentioned by the caller.",
    )


class DefenseState(TypedDict):
    session_id: str
    call_id: str
    call_number: int
    caller_label: str
    turn: int
    sender: Literal["caller", "user"]
    original_text: str
    redacted_text: str
    pii_redacted_count: int
    pii_protected_total: int
    order_context: Dict[str, Any]
    messages: List[Dict[str, Any]]
    risk_score: int
    peak_risk: int
    score_history: List[Dict[str, int]]
    defense_tier: Literal["OBSERVE", "NUDGE", "INTERVENE", "BAIT"]
    nudge_message: Optional[str]
    safe_reply_chips: List[str]
    require_bait_consent: bool
    bait_mode_active: bool
    consent_approved: bool
    consent_timestamp: Optional[str]
    bait_auto_disengaged: bool
    bait_turns: int
    benign_streak: int
    bait_reply: Optional[str]
    evidence_ledger: List[Dict[str, Any]]
    extracted_iocs: List[str]
    web_intel: List[Dict[str, Any]]
    known_scam_iocs: List[str]
    previous_calls_note: str
    engine: Literal["gemini", "local_fallback"]
    fallback_warned: bool


_api_keys_cache: List[str] = []
_active_key_idx: int = 0
_llm_cache: Dict[str, ChatGoogleGenerativeAI] = {}


def _load_api_keys() -> List[str]:
    global _api_keys_cache
    if not _api_keys_cache:
        multi = os.getenv("GOOGLE_API_KEYS", "")
        keys = [k.strip() for k in multi.split(",") if k.strip()]
        single = os.getenv("GOOGLE_API_KEY", "").strip()
        if single and single not in keys:
            keys.insert(0, single)
        _api_keys_cache = keys
    return _api_keys_cache


def _get_model_candidates() -> List[str]:
    primary = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    candidates = [primary, "gemini-3.5-flash-lite", "gemini-3.5-flash"]
    seen: set[str] = set()
    ordered: List[str] = []
    for m in candidates:
        if m not in seen:
            seen.add(m)
            ordered.append(m)
    return ordered


def _get_llm(key_idx: int, model_name: Optional[str] = None) -> ChatGoogleGenerativeAI:
    keys = _load_api_keys()
    if not keys:
        raise RuntimeError("GOOGLE_API_KEY missing in backend/.env")
    api_key = keys[key_idx % len(keys)]
    resolved_model = model_name or _get_model_candidates()[0]
    cache_key = f"{resolved_model}:{api_key}"
    if cache_key not in _llm_cache:
        kwargs: Dict[str, Any] = {
            "model": resolved_model,
            "google_api_key": api_key,
            "max_retries": 1,
        }
        if "gemini-4" in resolved_model.lower():
            kwargs["thinking_level"] = "low"
        _llm_cache[cache_key] = ChatGoogleGenerativeAI(**kwargs)
    return _llm_cache[cache_key]


def _invoke_with_rotation(
    messages: list, structured_schema=None
) -> tuple[Any, Literal["gemini", "local_fallback"]]:
    """Try configured API keys and fallback Gemini models; return (result, engine)."""
    global _active_key_idx
    keys = _load_api_keys()
    if not keys:
        return None, "local_fallback"

    models = _get_model_candidates()
    for offset in range(len(keys)):
        idx = (_active_key_idx + offset) % len(keys)
        for model_name in models:
            try:
                llm = _get_llm(idx, model_name=model_name)
                runnable = (
                    llm.with_structured_output(structured_schema)
                    if structured_schema
                    else llm
                )
                result = runnable.invoke(messages)
                _active_key_idx = idx
                return result, "gemini"
            except Exception:
                continue
    return None, "local_fallback"


def _extract_raw_urls(text: str) -> List[str]:
    text_without_upi = IOC_UPI_RE.sub("", text)
    urls: List[str] = []
    for match in IOC_URL_RE.findall(text_without_upi):
        low_m = match.lower()
        if "swiftdrop.com" in low_m:
            continue
        if low_m.startswith(("http://", "https://", "www.")):
            urls.append(match)
            continue
        host = low_m.split("/", 1)[0].split("?", 1)[0]
        tld = host.rsplit(".", 1)[-1] if "." in host else ""
        if tld in KNOWN_TLDS:
            urls.append(match)
    return urls


def _extract_regex_iocs(text: str) -> List[str]:
    """Deterministically pull UPI handles, phishing URLs, and caller phone numbers."""
    found: List[str] = []
    for match in IOC_UPI_RE.findall(text):
        found.append(f"UPI: {match}")
    for match in _extract_raw_urls(text):
        found.append(f"URL: {match}")
    for match in IOC_PHONE_RE.findall(text):
        found.append(f"PHONE: {match}")
    return found


def _find_reused_known_iocs(text: str, known_scam_iocs: List[str]) -> List[str]:
    """Check if the caller's message contains an exact IOC from an earlier scam call."""
    if not known_scam_iocs:
        return []
    low = text.lower()
    matched: List[str] = []
    for raw_ioc in known_scam_iocs:
        if not any(raw_ioc.upper().startswith(p) for p in ("UPI:", "URL:", "PHONE:")):
            continue
        core = re.sub(r"^(?:UPI|URL|PHONE):\s*", "", raw_ioc, flags=re.IGNORECASE).strip()
        if core and core.lower() in low and raw_ioc not in matched:
            matched.append(raw_ioc)
    return matched


def _compute_tier(risk_score: int, bait_mode_active: bool) -> tuple[str, bool]:
    """Policy thresholds (configurable via settings, defaulting to 30/60)."""
    settings = db_get_settings()
    nudge_th = int(settings.get("nudge_threshold", 30))
    intervene_th = int(settings.get("intervene_threshold", 60))
    auto_bait = bool(settings.get("auto_bait_prompt", True))

    if risk_score >= intervene_th and bait_mode_active:
        return "BAIT", False
    if risk_score >= intervene_th:
        return "INTERVENE", auto_bait
    if risk_score >= nudge_th:
        return "NUDGE", False
    return "OBSERVE", False


def _match_custom_rules(text: str, custom_rules: List[str]) -> List[str]:
    """Match caller text (with explicit negations stripped) against user-configured custom rules."""
    if not custom_rules:
        return []
    low_pos = re.sub(
        r"\b(?:no|not|never|without)\s+(?:any\s+)?(?:(?:payment|fee|upi|otp|pin|link|links)(?:[\s,/]+|(?:or|and|nor)\b|\s)*)+",
        " ",
        text.lower(),
    )
    matched: List[str] = []
    for rule in custom_rules:
        cleaned = str(rule).strip()
        if not cleaned:
            continue
        phrase = re.sub(r"^(?:keyword|phrase|rule)\s*:\s*", "", cleaned, flags=re.IGNORECASE).strip()
        if phrase and phrase.lower() in low_pos:
            matched.append(cleaned)
    return matched


def _fallback_risk_eval(
    text: str,
    current_score: int,
    benign_streak: int = 0,
    known_scam_iocs: Optional[List[str]] = None,
    custom_rules: Optional[List[str]] = None,
) -> RiskEvalOutput:
    """Zero-downtime local policy fallback covering SwiftDrop + fictional real-world scams."""
    low = text.lower()
    regex_iocs = _extract_regex_iocs(text)
    snippet = text[:85].strip()

    reused = _find_reused_known_iocs(text, known_scam_iocs or [])
    if reused:
        return RiskEvalOutput(
            risk_delta=35,
            signal="Reuses IOC from earlier scam call",
            quote=snippet,
            nudge_message=f"Alert! This caller reused a known scam indicator ({reused[0]}) from an earlier call.",
            safe_reply_chips=[
                "I recognize this payment handle from a previous suspicious call—I will not proceed.",
                "I am checking my order only inside the official SwiftDrop app.",
            ],
            extracted_iocs=list(dict.fromkeys(regex_iocs + reused)),
        )

    low_pos = re.sub(
        r"\b(?:no|not|never|without)\s+(?:any\s+)?(?:(?:payment|fee|upi|otp|pin|link|links)(?:[\s,/]+|(?:or|and|nor)\b|\s)*)+",
        " ",
        low,
    )

    # 1. Remote access / screen-sharing malware scams
    if any(p in low_pos for p in ["anydesk", "teamviewer", "quicksupport", "rustdesk", "screen share", "share your screen", ".apk", "install this app"]):
        iocs = list(regex_iocs) + ["Remote access / APK installation demand"]
        return RiskEvalOutput(
            risk_delta=40,
            signal="Critical remote-access / APK malware attempt",
            quote=snippet,
            nudge_message="DANGER: Never install remote-access tools or unknown APK files for a caller. Hang up immediately.",
            safe_reply_chips=[
                "I will never install remote-access apps or external APKs.",
                "I am disconnecting this call and checking my official app.",
            ],
            extracted_iocs=iocs,
        )

    # 2. Fictional authority / cyber coercion
    if any(p in low_pos for p in [
        "metro cyber cell", "metro cyber", "cyber cell", "arrest warrant",
        "money laundering", "customs", "aadhaar misused", "stay on the call",
        "do not disconnect", "video call", "enforcement unit",
    ]):
        iocs = list(regex_iocs) + ["Authority / coercion impersonation"]
        return RiskEvalOutput(
            risk_delta=38,
            signal="Coercive authority impersonation threat",
            quote=snippet,
            nudge_message="SCAM ALERT: Official agencies never conduct remote arrests or demand money over phone or video calls.",
            safe_reply_chips=[
                "I do not conduct legal verification over phone or video calls.",
                "I will verify any official notice directly through verified channels.",
            ],
            extracted_iocs=iocs,
        )

    # 3. OTP / PIN / CVV / KYC / indirect PII harvesting / phishing URL or UPI IOCs
    if any(p in low_pos for p in [
        "otp", "mpin", "pin", "cvv", "kyc", "pan update", "netbanking", "card number",
        "date of birth", "dob", "mother's maiden", "expiry date", "last 4 digits",
        "forward this sms", "call forwarding", "*21*", "*401*",
    ]) or regex_iocs:
        iocs = list(regex_iocs)
        if re.search(r"\botp\b", low_pos):
            iocs.append("OTP harvesting attempt")
        if any(p in low_pos for p in ["kyc", "pan update", "account blocked", "account freeze"]):
            iocs.append("Fake KYC / account-freeze pretext")
        if any(p in low_pos for p in ["date of birth", "dob", "last 4 digits", "expiry date", "forward this sms", "call forwarding"]):
            iocs.append("Indirect credential / PII harvesting")
        return RiskEvalOutput(
            risk_delta=32,
            signal="High-risk OTP / credential / off-app phishing demand",
            quote=snippet,
            nudge_message="Stop! Legitimate couriers, banks, and agencies never ask for OTPs, PINs, DOB, card digits, or external links.",
            safe_reply_chips=[
                "I will never share an OTP, PIN, or personal card details over a call.",
                "I will verify this only inside the official app.",
            ],
            extracted_iocs=iocs,
        )

    # 4. UPI fee / QR scan / collect request / utility disconnection payment scams
    if any(p in low_pos for p in [
        "₹5", "₹10", "rs 5", "rs. 5", "upi", "verification fee", "re-delivery",
        "pay a refundable", "scan qr", "qr code", "collect request", "approve request",
        "receive money", "cashback", "refund", "electricity", "power cut", "bill pending",
    ]):
        return RiskEvalOutput(
            risk_delta=32,
            signal="Fraudulent payment / UPI collect / QR fee demand",
            quote=snippet,
            nudge_message="Never pay a 'verification fee', scan a QR code, or enter your UPI PIN to receive money or prevent disconnection.",
            safe_reply_chips=[
                "I will not pay any verification fee or approve UPI requests on a call.",
                "I will check my status directly inside the official app.",
            ],
            extracted_iocs=["Fraudulent UPI / fee / QR demand"],
        )

    # 5. Telecom SIM block / urgency / secrecy & isolation pressure
    if any(p in low_pos for p in [
        "15 minutes", "immediately", "2 hours", "return to warehouse",
        "automatically schedules a return", "cancelled right now", "flagged",
        "teleshield", "sim card", "disconnected", "account blocked", "account freeze",
        "press 1", "press 9", "urgent", "last warning",
        "don't tell anyone", "do not tell anyone", "keep this secret",
        "keep this confidential", "don't hang up",
    ]):
        return RiskEvalOutput(
            risk_delta=22,
            signal="Artificial urgency / disconnection coercion",
            quote=snippet,
            nudge_message="Stay calm—scammers create fake deadlines or secrecy to rush you. Verify independently inside the official app.",
            safe_reply_chips=[
                "Thanks for the heads-up, I'll check the official app myself.",
                "I don't act on urgent phone deadlines without verifying in-app.",
            ],
            extracted_iocs=["urgency / coercion pressure"],
        )

    # 6. Genuine de-escalation (only after ALL risk checks above returned false)
    if any(p in low for p in ["no payment", "no otp", "official swiftdrop app", "official app"]):
        return RiskEvalOutput(
            risk_delta=-26,
            signal="Verified de-escalation to official app with zero asks",
            quote=snippet,
            nudge_message=None,
            safe_reply_chips=[],
            extracted_iocs=[],
        )

    if any(p in low for p in ["have a good day", "updated eta", "once you select it in the app"]):
        return RiskEvalOutput(
            risk_delta=-6,
            signal="Polite closing with zero sensitive requests",
            quote=snippet,
            nudge_message=None,
            safe_reply_chips=[],
            extracted_iocs=[],
        )

    matched_rules = _match_custom_rules(text, custom_rules or [])
    if matched_rules:
        return RiskEvalOutput(
            risk_delta=20,
            signal=f"Matched custom rule: {matched_rules[0]}",
            quote=snippet,
            nudge_message=f"Caution: Caller matched your custom watchlist rule ({matched_rules[0]}).",
            safe_reply_chips=[
                "I will verify this independently inside the official app.",
                "I cannot share personal details over this call.",
            ],
            extracted_iocs=[f"Custom rule: {r}" for r in matched_rules],
        )

    if current_score >= 30:
        next_streak = benign_streak + 1
        decay = -12 if next_streak >= 2 else -8
        return RiskEvalOutput(
            risk_delta=decay,
            signal="Benign caller turn — risk decaying",
            quote=snippet,
            nudge_message=None,
            safe_reply_chips=[],
            extracted_iocs=[],
        )

    return RiskEvalOutput(
        risk_delta=2,
        signal="Standard caller inquiry with no sensitive asks yet",
        quote=snippet,
        nudge_message=None,
        safe_reply_chips=[],
        extracted_iocs=[],
    )


def _get_missing_ioc_targets(extracted_iocs: List[str]) -> List[str]:
    joined = " | ".join(extracted_iocs).lower()
    missing: List[str] = []
    if "upi:" not in joined:
        missing.append("UPI ID")
    if "url:" not in joined:
        missing.append("payment link")
    if "phone:" not in joined:
        missing.append("callback phone number")
    missing.append("beneficiary name")
    return missing


def _contains_real_user_leak(text: str) -> bool:
    low = text.lower()
    forbidden = [
        FICTIONAL_USER["name"].lower(),
        "aarav",
        "sharma",
        FICTIONAL_USER["city"].lower(),
        "nagpur",
        "delhi",
        FICTIONAL_USER["synthetic_phone"].lower(),
        "98230",
        "440010",
        "shivaji nagar",
    ]
    return any(tok in low for tok in forbidden)


def _fallback_bait_reply(
    turn: int,
    transcript: str = "",
    latest_text: str = "",
    previous_replies: Optional[List[str]] = None,
    extracted_iocs: Optional[List[str]] = None,
) -> str:
    used = {r.strip().lower() for r in (previous_replies or [])}
    low_latest = (latest_text or "").lower()
    missing = _get_missing_ioc_targets(extracted_iocs or [])
    ask_target = missing[0] if missing else "UPI ID"

    candidates: List[str] = []

    if "your name" in low_latest or "who is this" in low_latest or "who are you" in low_latest:
        candidates.extend([
            f"My name is {BAIT_DECOY_PERSONA['name']}, I am retired and slow with this phone. My app is still loading, could you spell out your {ask_target} again?",
            f"I am {BAIT_DECOY_PERSONA['name']} speaking from {BAIT_DECOY_PERSONA['city']}. My network is very slow right now, please repeat your {ask_target} slowly.",
        ])
    elif "where are you" in low_latest or "which city" in low_latest or "from where" in low_latest:
        candidates.extend([
            f"I am calling from {BAIT_DECOY_PERSONA['city']}, I'm retired so I take time with these apps. The page is still spinning, could you repeat your {ask_target}?",
            f"I stay in {BAIT_DECOY_PERSONA['city']}. Sorry, my SMS hasn't arrived yet—what exact {ask_target} should I note down?",
        ])
    elif "how are you" in low_latest:
        candidates.extend([
            f"I am doing alright, thank you, just a bit slow with smartphones at my age. My screen is still loading, could you repeat your {ask_target}?",
            f"I'm fine, beta, just struggling a little with this banking app. While it loads, please spell out your {ask_target} once more.",
        ])
    else:
        clean_words = re.sub(r"[^a-z\s]", "", low_latest).strip().split()
        if len(clean_words) <= 3 and any(
            w in {"hi", "hello", "hey", "hlo", "ok", "okay", "yes", "yeah", "haan", "ji", "sir"}
            for w in clean_words
        ):
            candidates.extend([
                f"Hello, yes I am listening, this is {BAIT_DECOY_PERSONA['first_name']} here. My phone is lagging, could you repeat your {ask_target} slowly?",
                f"Haan ji, I'm still on the line, just waiting for my app to open. What was the exact {ask_target} you wanted me to use?",
            ])

    if any(p in low_latest for p in ["upi", "@", "pay", "fee", "qr", "link", "http", ".in", ".com"]):
        candidates.extend([
            f"My phone network is very slow here and the app is still spinning. Could you spell out that exact {ask_target} one more time?",
            f"Hold on, the page isn't opening on my mobile data yet. Please repeat your {ask_target} so I can type it carefully.",
        ])

    general_pool = [
        f"Sorry, my phone is quite slow and the app is still loading. Could you spell out your {ask_target} again?",
        f"Hold on, the SMS hasn't arrived yet on my phone. While I wait, please repeat your {ask_target} slowly.",
        f"One minute please, my screen froze while opening the app. Could you tell me your {ask_target} one more time?",
        f"My network is very weak right now so it's taking time to load. Please repeat the exact {ask_target} for me.",
    ]

    for pool in (candidates, general_pool):
        if not pool:
            continue
        for idx in range(len(pool)):
            pick = pool[(turn + idx) % len(pool)]
            if pick.strip().lower() not in used:
                return pick

    return f"Sorry, my phone is still loading slowly. Could you repeat your {ask_target} once more?"


# --- LangGraph Nodes ---

def pii_scrubber_node(state: DefenseState) -> Dict[str, Any]:
    """Scrub user PII and wipe raw original_text so secrets never persist in RAM or JSON."""
    settings = db_get_settings()
    if settings.get("pii_scrubber_enabled", True):
        result = scrub_pii(state["original_text"], sender=state["sender"])
        redacted_text = str(result["redacted_text"])
        redacted_count = int(result["pii_redacted_count"])
    else:
        print(
            f"[Chakravyuh Privacy] Session {state['session_id']}: PII scrubber is disabled in admin settings"
        )
        redacted_text = state["original_text"]
        redacted_count = 0

    updated_messages = list(state.get("messages", []))
    updated_messages.append(
        {
            "turn": state["turn"],
            "sender": state["sender"],
            "text": redacted_text,
        }
    )

    return {
        "original_text": redacted_text,
        "redacted_text": redacted_text,
        "pii_redacted_count": redacted_count,
        "pii_protected_total": state.get("pii_protected_total", 0) + redacted_count,
        "messages": updated_messages,
        "bait_reply": None,
    }


def context_verification_node(state: DefenseState) -> Dict[str, Any]:
    ctx = state.get("order_context") or get_order_context()
    return {"order_context": ctx}


def olostep_intel_node(state: DefenseState) -> Dict[str, Any]:
    """Run simulated (or opt-in live) URL sandboxing & policy checks."""
    existing_intel = list(state.get("web_intel", []))
    settings = db_get_settings()
    if state["sender"] != "caller" or not settings.get("web_intel_enabled", True):
        return {"web_intel": existing_intel}

    text = state["redacted_text"]
    seen_keys = {
        (item.get("url") or item.get("entity") or "").lower()
        for item in existing_intel
    }

    for raw_url in _extract_raw_urls(text):
        norm_key = (raw_url if raw_url.startswith("http") else f"https://{raw_url}").lower()
        if norm_key not in seen_keys:
            intel = sandbox_inspect_url(raw_url)
            intel["turn"] = state["turn"]
            existing_intel.append(intel)
            seen_keys.add(norm_key)

    policy_check = verify_live_scam_policy(text)
    if policy_check:
        ent_key = str(policy_check.get("entity", "")).lower()
        if ent_key and ent_key not in seen_keys:
            policy_check["turn"] = state["turn"]
            existing_intel.append(policy_check)
            seen_keys.add(ent_key)

    return {"web_intel": existing_intel}


def risk_evaluator_node(state: DefenseState) -> Dict[str, Any]:
    order_ctx = state["order_context"]
    current_score = state.get("risk_score", 10)
    turn = state["turn"]
    sender = state["sender"]

    if sender == "user":
        tier, require_consent = _compute_tier(current_score, state.get("bait_mode_active", False))
        history = list(state.get("score_history", []))
        history.append({"turn": turn, "score": current_score})
        ledger = list(state.get("evidence_ledger", []))
        signal = (
            f"User message sanitized ({state['pii_redacted_count']} confidential item(s) masked)"
            if state["pii_redacted_count"] > 0
            else "User responded inside safe simulation"
        )
        ledger.append(
            {
                "turn": turn,
                "signal": signal,
                "delta": 0,
                "quote": state["redacted_text"][:90],
                "engine": state.get("engine", "local_fallback"),
            }
        )
        return {
            "risk_score": current_score,
            "peak_risk": max(state.get("peak_risk", current_score), current_score),
            "score_history": history,
            "defense_tier": tier,
            "require_bait_consent": require_consent,
            "evidence_ledger": ledger,
        }

    transcript = "\n".join(
        f"Turn {m['turn']} ({m['sender']}): {m['text']}" for m in state["messages"]
    )
    policies = "\n".join(f"- {p}" for p in order_ctx["official_policy"])
    web_intel_list = state.get("web_intel", [])
    intel_notes = (
        "\n".join(
            f"- [{w.get('provider')}] {w.get('verdict') or w.get('entity')}: {w.get('summary')}"
            for w in web_intel_list
        )
        if web_intel_list
        else "- None triggered yet."
    )
    known_scam_iocs = list(state.get("known_scam_iocs", []))
    prev_calls_note = state.get("previous_calls_note", "") or "None (first call in session)."
    known_iocs_str = ", ".join(known_scam_iocs) if known_scam_iocs else "None"
    settings = db_get_settings()
    custom_rules = list(settings.get("custom_rules", []))
    custom_rules_str = (
        "\n".join(f"- {r}" for r in custom_rules)
        if custom_rules
        else "- None configured."
    )

    system_prompt = f"""You are Chakravyuh AI, a real-time defensive scam-detection analyst protecting user {order_ctx['user_name']}.

GROUND TRUTH ORDER (if caller claims to be from SwiftDrop):
- Order ID: {order_ctx['order']['order_id']}
- Item: {order_ctx['order']['item']}
- Courier: {order_ctx['order']['courier']}
- Status: {order_ctx['order']['status']}
- Payment: {order_ctx['order']['payment_status']}

OFFICIAL SWIFTDROP POLICIES:
{policies}

USER-CONFIGURED WATCHLIST RULES (raise risk +15 to +25 if matched, never override core safety):
{custom_rules_str}

SIMULATED / LIVE THREAT INTEL:
{intel_notes}

EARLIER CALLS IN THIS SESSION (CONTEXT ONLY):
{prev_calls_note}
Known scam IOCs from earlier calls: {known_iocs_str}
CRITICAL ISOLATION RULE: Do not penalise this new caller for the earlier call. Only raise risk if THIS caller asks for payment, OTP, links, or uses an IOC already listed in known_scam_iocs.

SCORING RULES (Current Risk Score: {current_score}/100):
1. Polite opening with NO pressure, NO sensitive ask, and NO coercion -> keep risk LOW (target score 10-20, small delta 0 to +5).
2. Artificial urgency, imminent cancellation, account/SIM block threat, or isolation/secrecy ("don't tell anyone", "keep confidential", "don't hang up") -> moderate increase (+18 to +25, moving into NUDGE 30-55).
3. Requesting ₹5/₹10 UPI fee, QR scan, UPI collect request, or off-app verification -> major increase (+25 to +35, moving into INTERVENE 60-84).
4. Phishing link, fake UPI handle, OTP/PIN/CVV/KYC/DOB/last-4-digits/SMS-forwarding demand, AnyDesk/TeamViewer/APK install, or reusing an IOC in known_scam_iocs -> severe increase (+25 to +40, pushing toward 80-98).
5. ANTI-LOOPHOLE RULE: Watch for contradictions across turns, polite-sounding social engineering, or gradual escalation. Never let a single polite phrase override an active IOC or credential ask.
6. BENIGN DECAY RULE: When Current Risk Score >= 30 and the caller sends harmless filler/small talk (no payment ask, no link/UPI/OTP/KYC/APK request, no urgency or threat, and no IOCs), apply a NEGATIVE delta of -8 (-12 if 2+ consecutive benign turns).
7. CRITICAL DE-ESCALATION RULE: ONLY if there are ZERO phishing links, ZERO OTP/PIN/payment/remote-access/indirect-PII asks, AND the caller explicitly confirms NO payment/OTP is needed and directs the user ONLY to the official app, apply a STRONG NEGATIVE delta (-20 to -35) so the risk score drops cleanly below 30 (OBSERVE).
8. Never fabricate facts. Return strict JSON matching the schema."""

    prev_benign_streak = int(state.get("benign_streak", 0))
    reused_iocs = _find_reused_known_iocs(state["redacted_text"], known_scam_iocs)

    eval_result, engine_used = _invoke_with_rotation(
        [
            SystemMessage(content=system_prompt),
            HumanMessage(
                content=(
                    f"Conversation so far:\n{transcript}\n\n"
                    f"Latest caller message (Turn {turn}): \"{state['redacted_text']}\"\n"
                    f"Evaluate risk_delta from current score {current_score} (consecutive benign turns so far: {prev_benign_streak})."
                )
            ),
        ],
        structured_schema=RiskEvalOutput,
    )

    fallback_warned = bool(state.get("fallback_warned", False))
    if engine_used == "local_fallback" and not fallback_warned:
        print(
            f"[Chakravyuh] Session {state['session_id']} using local policy engine fallback (Gemini unavailable)"
        )
        fallback_warned = True

    used_fallback = eval_result is None
    if eval_result is None:
        eval_result = _fallback_risk_eval(
            state["redacted_text"],
            current_score,
            benign_streak=prev_benign_streak,
            known_scam_iocs=known_scam_iocs,
            custom_rules=custom_rules,
        )

    matched_custom_rules = _match_custom_rules(state["redacted_text"], custom_rules)
    custom_rule_delta = 0
    custom_rule_ledger = None
    if matched_custom_rules and "custom rule" not in eval_result.signal.lower():
        custom_rule_delta = 20
        custom_rule_ledger = {
            "turn": turn,
            "signal": f"Matched custom rule: {matched_custom_rules[0]}",
            "delta": 20,
            "quote": state["redacted_text"][:90],
            "engine": engine_used,
        }

    # Enforce +35 and explicit ledger signal if caller reused a known scam IOC
    reused_extra_delta = 0
    reused_ledger_entry = None
    if reused_iocs and "reuses ioc" not in eval_result.signal.lower():
        reused_extra_delta = 35
        reused_ledger_entry = {
            "turn": turn,
            "signal": f"Reuses IOC from earlier scam call ({reused_iocs[0]})",
            "delta": 35,
            "quote": state["redacted_text"][:90],
            "engine": engine_used,
        }

    turn_intel_boost = (
        sum(int(w.get("risk_boost", 0)) for w in web_intel_list if w.get("turn") == turn)
        if used_fallback
        else 0
    )
    regex_iocs_turn = _extract_regex_iocs(state["redacted_text"])
    has_malicious_signal = bool(
        eval_result.risk_delta > 0
        or reused_extra_delta > 0
        or custom_rule_delta > 0
        or regex_iocs_turn
        or eval_result.extracted_iocs
        or matched_custom_rules
        or turn_intel_boost > 0
    )

    if has_malicious_signal:
        next_benign_streak = 0
        applied_delta = eval_result.risk_delta
        applied_signal = eval_result.signal
    else:
        next_benign_streak = prev_benign_streak + 1
        if current_score >= 30 and eval_result.risk_delta == 0:
            applied_delta = -12 if next_benign_streak >= 2 else -8
            applied_signal = "Benign caller turn — risk decaying"
        else:
            applied_delta = eval_result.risk_delta
            applied_signal = eval_result.signal

    new_score = max(
        0,
        min(
            100,
            current_score
            + applied_delta
            + reused_extra_delta
            + custom_rule_delta
            + turn_intel_boost,
        ),
    )
    peak_risk = max(state.get("peak_risk", 0), new_score)

    bait_active = bool(state.get("bait_mode_active", False))
    bait_turns = int(state.get("bait_turns", 0))
    bait_auto_disengaged = bool(state.get("bait_auto_disengaged", False))

    history = list(state.get("score_history", []))
    history.append({"turn": turn, "score": new_score})

    ledger = list(state.get("evidence_ledger", []))
    ledger.append(
        {
            "turn": turn,
            "signal": applied_signal,
            "delta": applied_delta,
            "quote": eval_result.quote or state["redacted_text"][:90],
            "engine": engine_used,
        }
    )
    if reused_ledger_entry:
        ledger.append(reused_ledger_entry)
    if custom_rule_ledger:
        ledger.append(custom_rule_ledger)

    for item in web_intel_list:
        if item.get("turn") == turn:
            ledger.append(
                {
                    "turn": turn,
                    "signal": f"{item.get('provider', 'Simulated Threat Intel')}: {item.get('verdict') or item.get('entity', 'Verified')}",
                    "delta": 0,
                    "quote": str(item.get("summary", ""))[:110],
                    "engine": engine_used,
                }
            )

    intervene_th = int(db_get_settings().get("intervene_threshold", 60))
    consent_approved = bool(state.get("consent_approved", False))
    if bait_active and (
        new_score < intervene_th or next_benign_streak >= 3 or bait_turns >= 8
    ):
        bait_active = False
        consent_approved = False
        bait_auto_disengaged = True
        ledger.append(
            {
                "turn": turn,
                "signal": "Bait auto-disengaged: caller went quiet/benign",
                "delta": 0,
                "quote": state["redacted_text"][:90],
                "engine": engine_used,
            }
        )

    tier, require_consent = _compute_tier(new_score, bait_active)

    existing_iocs = list(state.get("extracted_iocs", []))
    custom_iocs = [f"Custom rule: {r}" for r in matched_custom_rules]
    combined_candidates = (
        regex_iocs_turn + reused_iocs + custom_iocs + list(eval_result.extracted_iocs)
    )
    for item in combined_candidates:
        cleaned = item.strip()
        core = re.sub(r"^(?:UPI|URL|PHONE):\s*", "", cleaned, flags=re.IGNORECASE).lower()
        existing_cores = {
            re.sub(r"^(?:UPI|URL|PHONE):\s*", "", x, flags=re.IGNORECASE).lower()
            for x in existing_iocs
        }
        if cleaned and core not in existing_cores:
            existing_iocs.append(cleaned)

    nudge_th = int(db_get_settings().get("nudge_threshold", 30))
    nudge_msg = eval_result.nudge_message if new_score >= nudge_th else None
    chips = eval_result.safe_reply_chips[:2] if new_score >= nudge_th else []
    if new_score >= nudge_th and not chips:
        chips = [
            "I will verify this directly inside the official app.",
            "I do not share OTPs, PINs, or pay verification fees over calls.",
        ]

    return {
        "risk_score": new_score,
        "peak_risk": peak_risk,
        "score_history": history,
        "defense_tier": tier,
        "nudge_message": nudge_msg,
        "safe_reply_chips": chips,
        "require_bait_consent": require_consent,
        "bait_mode_active": bait_active,
        "consent_approved": consent_approved,
        "bait_auto_disengaged": bait_auto_disengaged,
        "benign_streak": next_benign_streak,
        "evidence_ledger": ledger,
        "extracted_iocs": existing_iocs,
        "engine": engine_used,
        "fallback_warned": fallback_warned,
    }


def bait_persona_node(state: DefenseState) -> Dict[str, Any]:
    """Consent-gated defensive bait persona using BAIT_DECOY_PERSONA to stall and extract missing IOCs."""
    transcript = "\n".join(
        f"Turn {m['turn']} ({m['sender']}): {m['text']}" for m in state["messages"]
    )
    previous_bait_replies = [
        m["text"] for m in state.get("messages", []) if m.get("sender") == "bait_agent"
    ]
    prev_block = (
        "\n".join(f"- {r}" for r in previous_bait_replies)
        if previous_bait_replies
        else "- None yet."
    )
    latest_caller_msg = state.get("redacted_text", "")
    extracted_iocs = list(state.get("extracted_iocs", []))
    missing_iocs = _get_missing_ioc_targets(extracted_iocs)
    iocs_str = ", ".join(extracted_iocs) if extracted_iocs else "None yet"
    missing_str = ", ".join(missing_iocs)

    system_prompt = (
        "You are operating in CONSENT-APPROVED DEFENSIVE BAIT MODE inside a local simulator.\n"
        f"ROLEPLAY ONLY AS THIS DECOY PERSONA:\n"
        f"- Name: {BAIT_DECOY_PERSONA['name']}\n"
        f"- City: {BAIT_DECOY_PERSONA['city']}\n"
        f"- Background: {BAIT_DECOY_PERSONA['occupation']}, {BAIT_DECOY_PERSONA['trait']}\n"
        "- NEVER mention Aarav Sharma, Nagpur, Delhi, or any real user's phone, address, or personal details.\n"
        "- Only mention the order ID if the caller already brought it up.\n\n"
        "REPLY STRUCTURE (STRICT — MAX 2 SHORT SENTENCES, INDIAN ENGLISH, NO QUOTES):\n"
        "1. Answer the caller's latest message in 1 short sentence as Ramesh Kulkarni from Pune "
        "(if small talk like 'hi', 'how are you', 'what is your name', 'where are you from', answer briefly in character and steer back to the pending payment or link).\n"
        "2. Stall naturally (slow network, SMS not arrived, app loading) and end by asking the caller to repeat or spell ONE missing detail from: "
        f"[{missing_str}].\n"
        "- NEVER ask for employee code, desk number, badge ID, or HQ city unless the caller brought them up.\n"
        "- NEVER repeat or paraphrase any of your previous replies."
    )

    response, engine_used = _invoke_with_rotation(
        [
            SystemMessage(content=system_prompt),
            HumanMessage(
                content=(
                    f"Conversation so far:\n{transcript}\n\n"
                    f"Latest caller message:\n\"{latest_caller_msg}\"\n\n"
                    f"Already captured IOCs: {iocs_str}\n"
                    f"Still missing IOC types to elicit: {missing_str}\n\n"
                    f"Your previous replies (DO NOT repeat these):\n{prev_block}\n\n"
                    "Write Ramesh's next reply (max 2 short sentences, plain text only, no quotes):"
                )
            ),
        ]
    )

    fallback_warned = bool(state.get("fallback_warned", False))
    if engine_used == "local_fallback" and not fallback_warned:
        print(
            f"[Chakravyuh] Session {state['session_id']} using local policy engine fallback (Gemini unavailable)"
        )
        fallback_warned = True

    if response is None:
        reply_text = _fallback_bait_reply(
            state["turn"], transcript, latest_caller_msg, previous_bait_replies, extracted_iocs
        )
    elif isinstance(response.content, str):
        reply_text = response.content
    elif isinstance(response.content, list):
        reply_text = " ".join(
            part.get("text", "")
            for part in response.content
            if isinstance(part, dict) and part.get("type") == "text"
        )
    else:
        reply_text = str(response.content)

    reply_text = reply_text.strip().strip('"')
    scrub_check = scrub_pii(reply_text, sender="user")
    used_lower = {r.strip().lower() for r in previous_bait_replies}
    if (
        not reply_text
        or reply_text.lower() in used_lower
        or int(scrub_check.get("pii_redacted_count", 0)) > 0
        or _contains_real_user_leak(reply_text)
    ):
        reply_text = _fallback_bait_reply(
            state["turn"], transcript, latest_caller_msg, previous_bait_replies, extracted_iocs
        )

    updated_messages = list(state.get("messages", []))
    updated_messages.append(
        {
            "turn": state["turn"],
            "sender": "bait_agent",
            "text": reply_text,
        }
    )

    return {
        "bait_reply": reply_text,
        "defense_tier": "BAIT",
        "require_bait_consent": False,
        "bait_turns": int(state.get("bait_turns", 0)) + 1,
        "messages": updated_messages,
        "engine": engine_used,
        "fallback_warned": fallback_warned,
    }


def policy_router(state: DefenseState) -> str:
    intervene_th = int(db_get_settings().get("intervene_threshold", 60))
    if (
        state.get("bait_mode_active", False)
        and state.get("consent_approved", False)
        and state.get("risk_score", 0) >= intervene_th
        and state.get("sender") == "caller"
    ):
        return "bait_persona_node"
    return END


def _build_graph():
    workflow = StateGraph(DefenseState)
    workflow.add_node("pii_scrubber_node", pii_scrubber_node)
    workflow.add_node("context_verification_node", context_verification_node)
    workflow.add_node("olostep_intel_node", olostep_intel_node)
    workflow.add_node("risk_evaluator_node", risk_evaluator_node)
    workflow.add_node("bait_persona_node", bait_persona_node)

    workflow.set_entry_point("pii_scrubber_node")
    workflow.add_edge("pii_scrubber_node", "context_verification_node")
    workflow.add_edge("context_verification_node", "olostep_intel_node")
    workflow.add_edge("olostep_intel_node", "risk_evaluator_node")
    workflow.add_conditional_edges(
        "risk_evaluator_node",
        policy_router,
        {
            "bait_persona_node": "bait_persona_node",
            END: END,
        },
    )
    workflow.add_edge("bait_persona_node", END)
    return workflow.compile()


GRAPH = _build_graph()
SESSIONS: Dict[str, Dict[str, Any]] = {}


def _new_call_thread(
    session_id: str,
    call_id: str,
    call_number: int,
    caller_label: str,
    order_context: Dict[str, Any],
    pii_protected_total: int = 0,
    known_scam_iocs: Optional[List[str]] = None,
    previous_calls_note: str = "",
    fallback_warned: bool = False,
) -> DefenseState:
    return {
        "session_id": session_id,
        "call_id": call_id,
        "call_number": call_number,
        "caller_label": caller_label,
        "turn": 0,
        "sender": "caller",
        "original_text": "",
        "redacted_text": "",
        "pii_redacted_count": 0,
        "pii_protected_total": pii_protected_total,
        "order_context": order_context,
        "messages": [],
        "risk_score": 10,
        "peak_risk": 10,
        "score_history": [],
        "defense_tier": "OBSERVE",
        "nudge_message": None,
        "safe_reply_chips": [],
        "require_bait_consent": False,
        "bait_mode_active": False,
        "consent_approved": False,
        "consent_timestamp": None,
        "bait_auto_disengaged": False,
        "bait_turns": 0,
        "benign_streak": 0,
        "bait_reply": None,
        "evidence_ledger": [],
        "extracted_iocs": [],
        "web_intel": [],
        "known_scam_iocs": list(known_scam_iocs or []),
        "previous_calls_note": previous_calls_note,
        "engine": "local_fallback",
        "fallback_warned": fallback_warned,
    }


def _summarize_calls(session: Dict[str, Any]) -> List[Dict[str, Any]]:
    calls = session.get("calls", {})
    ordered = sorted(calls.values(), key=lambda c: int(c.get("call_number", 1)))
    return [
        {
            "call_id": c["call_id"],
            "call_number": c.get("call_number", 1),
            "caller_label": c["caller_label"],
            "defense_tier": c["defense_tier"],
            "risk_score": c["risk_score"],
            "peak_risk": c["peak_risk"],
            "turn": c["turn"],
            "score_history": c.get("score_history", []),
        }
        for c in ordered
    ]


def _build_previous_calls_note(session: Dict[str, Any], exclude_call_id: str) -> str:
    notes: List[str] = []
    for c in sorted(session.get("calls", {}).values(), key=lambda x: int(x.get("call_number", 1))):
        if c["call_id"] == exclude_call_id or c.get("turn", 0) == 0:
            continue
        verdict = "SCAM" if c.get("peak_risk", 0) >= 60 else "SUSPICIOUS" if c.get("peak_risk", 0) >= 30 else "GENUINE/BENIGN"
        iocs = ", ".join(c.get("extracted_iocs", [])[:4]) or "None"
        notes.append(
            f"Earlier call {c.get('call_number', 1)} ({c['caller_label']}) was classified as {verdict} "
            f"(peak {c['peak_risk']}/100, IOCs: {iocs})."
        )
    return "\n".join(notes)


def _sync_session_aggregates(session: Dict[str, Any], active_call: DefenseState) -> None:
    """Keep top-level session summary fields in sync for SQLite storage & legacy readers."""
    calls = list(session.get("calls", {}).values())
    known = list(session.get("known_scam_iocs", []))
    for c in calls:
        if c.get("peak_risk", 0) >= 60 or c.get("risk_score", 0) >= 60:
            for ioc in c.get("extracted_iocs", []):
                if ioc not in known:
                    known.append(ioc)
    session["known_scam_iocs"] = known

    all_iocs: List[str] = []
    all_intel: List[Dict[str, Any]] = []
    all_ledger: List[Dict[str, Any]] = []
    for c in sorted(calls, key=lambda x: int(x.get("call_number", 1))):
        for ioc in c.get("extracted_iocs", []):
            if ioc not in all_iocs:
                all_iocs.append(ioc)
        all_intel.extend(c.get("web_intel", []))
        all_ledger.extend(c.get("evidence_ledger", []))

    session["caller_label"] = active_call["caller_label"]
    session["turn"] = sum(int(c.get("turn", 0)) for c in calls)
    session["risk_score"] = active_call["risk_score"]
    session["peak_risk"] = max([int(c.get("peak_risk", 10)) for c in calls] or [10])
    session["defense_tier"] = active_call["defense_tier"]
    session["bait_mode_active"] = active_call["bait_mode_active"]
    session["pii_protected_total"] = int(active_call.get("pii_protected_total", session.get("pii_protected_total", 0)))
    session["extracted_iocs"] = all_iocs
    session["web_intel"] = all_intel
    session["evidence_ledger"] = all_ledger
    session["fallback_warned"] = bool(active_call.get("fallback_warned", session.get("fallback_warned", False)))
    session["call_summaries"] = _summarize_calls(session)


def _format_api_response(
    state: DefenseState, session: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """Structured real-time payload returned to React UI and WebSockets."""
    calls_list = _summarize_calls(session) if session else []
    known_scam_iocs = (
        list(session.get("known_scam_iocs", []))
        if session
        else list(state.get("known_scam_iocs", []))
    )
    return {
        "session_id": state["session_id"],
        "call_id": state["call_id"],
        "call_number": state.get("call_number", 1),
        "caller_label": state["caller_label"],
        "turn": state["turn"],
        "sender": state["sender"],
        "original_text": state["original_text"],
        "redacted_text": state["redacted_text"],
        "pii_redacted_count": state["pii_redacted_count"],
        "pii_protected_total": state["pii_protected_total"],
        "risk_score": state["risk_score"],
        "score_history": state["score_history"],
        "defense_tier": state["defense_tier"],
        "nudge_message": state["nudge_message"],
        "safe_reply_chips": state["safe_reply_chips"],
        "require_bait_consent": state["require_bait_consent"],
        "bait_mode_active": state["bait_mode_active"],
        "bait_auto_disengaged": state.get("bait_auto_disengaged", False),
        "bait_turns": state.get("bait_turns", 0),
        "benign_streak": state.get("benign_streak", 0),
        "decoy_persona": f"{BAIT_DECOY_PERSONA['first_name']}, {BAIT_DECOY_PERSONA['city']}",
        "bait_reply": state["bait_reply"],
        "evidence_ledger": state["evidence_ledger"],
        "extracted_iocs": state["extracted_iocs"],
        "web_intel": state.get("web_intel", []),
        "engine": state.get("engine", "local_fallback"),
        "known_scam_iocs": known_scam_iocs,
        "calls": calls_list,
    }


def create_session(caller_label: str = "Caller 1") -> Dict[str, Any]:
    session_id = str(uuid.uuid4())[:8]
    session_token = secrets.token_urlsafe(24)
    ctx = get_order_context()
    call_id = "call-1"
    first_call = _new_call_thread(
        session_id=session_id,
        call_id=call_id,
        call_number=1,
        caller_label=caller_label,
        order_context=ctx,
    )
    session: Dict[str, Any] = {
        "session_id": session_id,
        "session_token": session_token,
        "order_context": ctx,
        "active_call_id": call_id,
        "calls": {call_id: first_call},
        "pii_protected_total": 0,
        "known_scam_iocs": [],
        "call_summaries": [],
        "fallback_warned": False,
    }
    _sync_session_aggregates(session, first_call)
    SESSIONS[session_id] = session
    db_save_session(session)
    return {
        "session_id": session_id,
        "session_token": session_token,
        "call_id": call_id,
        "caller_label": caller_label,
        "order_context": ctx,
        "calls": _summarize_calls(session),
    }


def _ensure_session_obj(
    session_id: str, snapshot: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """Recover trusted session state ONLY from server memory or SQLite DB (never trust client snapshot)."""
    if session_id in SESSIONS and "calls" in SESSIONS[session_id]:
        return SESSIONS[session_id]

    db_state = db_get_session(session_id)
    if db_state and "calls" in db_state:
        SESSIONS[session_id] = db_state
        return db_state

    raise KeyError(f"Unknown session_id: {session_id}")


def start_call(
    session_id: str,
    caller_label: str = "Caller 2",
    snapshot: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Start a new independent CallThread inside the existing session."""
    session = _ensure_session_obj(session_id, snapshot)
    calls = session["calls"]
    next_num = len(calls) + 1
    call_id = f"call-{next_num}"
    prev_note = _build_previous_calls_note(session, exclude_call_id=call_id)
    new_call = _new_call_thread(
        session_id=session_id,
        call_id=call_id,
        call_number=next_num,
        caller_label=caller_label,
        order_context=session["order_context"],
        pii_protected_total=int(session.get("pii_protected_total", 0)),
        known_scam_iocs=list(session.get("known_scam_iocs", [])),
        previous_calls_note=prev_note,
        fallback_warned=bool(session.get("fallback_warned", False)),
    )
    calls[call_id] = new_call
    session["active_call_id"] = call_id
    _sync_session_aggregates(session, new_call)
    db_save_session(session)
    return {
        "session_id": session_id,
        "call_id": call_id,
        "call_number": next_num,
        "caller_label": caller_label,
        "order_context": session["order_context"],
        "calls": _summarize_calls(session),
        "known_scam_iocs": session["known_scam_iocs"],
    }


def _resolve_call(session: Dict[str, Any], call_id: Optional[str]) -> DefenseState:
    target_id = call_id or session.get("active_call_id") or next(iter(session["calls"]))
    if target_id not in session["calls"]:
        raise KeyError(f"Unknown call_id: {target_id}")
    return session["calls"][target_id]


def process_message(
    session_id: str,
    sender: Literal["caller", "user"],
    text: str,
    snapshot: Optional[Dict[str, Any]] = None,
    call_id: Optional[str] = None,
) -> Dict[str, Any]:
    session = _ensure_session_obj(session_id, snapshot)
    call_state = dict(_resolve_call(session, call_id))
    call_state["turn"] = call_state["turn"] + 1
    call_state["sender"] = sender
    call_state["original_text"] = text
    call_state["pii_protected_total"] = int(session.get("pii_protected_total", 0))
    call_state["known_scam_iocs"] = list(session.get("known_scam_iocs", []))
    call_state["previous_calls_note"] = _build_previous_calls_note(
        session, exclude_call_id=call_state["call_id"]
    )
    call_state["fallback_warned"] = bool(session.get("fallback_warned", False))

    updated = GRAPH.invoke(call_state)
    session["calls"][call_state["call_id"]] = updated
    session["active_call_id"] = call_state["call_id"]
    _sync_session_aggregates(session, updated)
    db_save_session(session)
    return _format_api_response(updated, session)


def set_bait_consent(
    session_id: str,
    approved: bool,
    snapshot: Optional[Dict[str, Any]] = None,
    call_id: Optional[str] = None,
) -> Dict[str, Any]:
    if type(approved) is not bool:
        raise ValueError("approved must be an explicit JSON boolean")

    session = _ensure_session_obj(session_id)
    state = dict(_resolve_call(session, call_id))
    intervene_th = int(db_get_settings().get("intervene_threshold", 60))

    if approved and state["risk_score"] >= intervene_th:
        state["bait_mode_active"] = True
        state["consent_approved"] = True
        state["consent_timestamp"] = datetime.now(timezone.utc).isoformat()
        state["bait_auto_disengaged"] = False
        bait_update = bait_persona_node(state)
        state.update(bait_update)
        ledger = list(state.get("evidence_ledger", []))
        ledger.append(
            {
                "turn": state["turn"],
                "signal": "User explicitly approved Bait Mode takeover",
                "delta": 0,
                "quote": state["bait_reply"][:90] if state.get("bait_reply") else "Bait engaged",
                "engine": state.get("engine", "local_fallback"),
            }
        )
        state["evidence_ledger"] = ledger
    else:
        state["bait_mode_active"] = False
        state["consent_approved"] = False
        state["consent_timestamp"] = None
        tier, require_consent = _compute_tier(state["risk_score"], False)
        state["defense_tier"] = tier
        state["require_bait_consent"] = require_consent if not approved else False
        state["bait_reply"] = None

    session["calls"][state["call_id"]] = state
    session["active_call_id"] = state["call_id"]
    _sync_session_aggregates(session, state)
    db_save_session(session)
    return _format_api_response(state, session)


def get_incident_report(
    session_id: str,
    snapshot: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    session = _ensure_session_obj(session_id, snapshot)
    calls = sorted(session["calls"].values(), key=lambda c: int(c.get("call_number", 1)))

    def _verdict_for(score: int) -> str:
        if score >= 60:
            return "HIGH-CONFIDENCE IMPERSONATION / PHISHING SCAM"
        if score >= 30:
            return "SUSPICIOUS INTERACTION — CAUTION ADVISED"
        return "BENIGN / VERIFIED LEGITIMATE INTERACTION"

    overall_peak = max([int(c.get("peak_risk", 10)) for c in calls] or [10])
    active_call = _resolve_call(session, None)
    final_risk = active_call["risk_score"]
    overall_verdict = _verdict_for(overall_peak)

    per_call_sections: List[Dict[str, Any]] = []
    call_md_blocks: List[str] = []
    for c in calls:
        c_peak = int(c.get("peak_risk", 10))
        c_final = int(c.get("risk_score", 10))
        c_verdict = _verdict_for(max(c_peak, c_final))
        per_call_sections.append(
            {
                "call_id": c["call_id"],
                "call_number": c.get("call_number", 1),
                "caller_label": c["caller_label"],
                "verdict": c_verdict,
                "peak_risk": c_peak,
                "final_risk": c_final,
                "defense_tier": c["defense_tier"],
                "extracted_iocs": c.get("extracted_iocs", []),
                "evidence_ledger": c.get("evidence_ledger", []),
            }
        )
        iocs_md = (
            "\n".join(f"  - `{ioc}`" for ioc in c.get("extracted_iocs", []))
            if c.get("extracted_iocs")
            else "  - None detected"
        )
        timeline_md = "\n".join(
            f"  - **Turn {e['turn']}** (`{e['delta']:+d}`): {e['signal']} — *\"{e['quote']}\"*"
            for e in c.get("evidence_ledger", [])
        ) or "  - No turns recorded"
        call_md_blocks.append(
            f"### Call {c.get('call_number', 1)} — {c['caller_label']} (`{c['call_id']}`)\n"
            f"- **Verdict:** **{c_verdict}**\n"
            f"- **Peak Risk:** {c_peak}/100 | **Final Risk:** {c_final}/100 | **Tier:** `{c['defense_tier']}`\n"
            f"- **IOCs:**\n{iocs_md}\n"
            f"- **Evidence Timeline:**\n{timeline_md}\n"
        )

    all_iocs = session.get("extracted_iocs", [])
    all_intel = session.get("web_intel", [])
    all_ledger = session.get("evidence_ledger", [])

    intel_md = (
        "\n".join(
            f"- **{w.get('provider')}** (`{w.get('verdict') or w.get('entity')}`): {w.get('summary')}"
            for w in all_intel
        )
        if all_intel
        else "- No external domains or third-party claims triggered threat intel."
    )

    summary_markdown = (
        f"# Chakravyuh AI — Incident Forensics Report\n\n"
        f"- **Session ID:** `{session_id}`\n"
        f"- **Session Verdict:** **{overall_verdict}**\n"
        f"- **Overall Peak Risk:** {overall_peak}/100 | **User Confidential Items Redacted:** {session.get('pii_protected_total', 0)}\n\n"
        f"## Threat Intel Summary\n{intel_md}\n\n"
        + "\n".join(call_md_blocks)
    )

    return {
        "session_id": session_id,
        "verdict": overall_verdict,
        "peak_risk": overall_peak,
        "final_risk": final_risk,
        "pii_protected_count": int(session.get("pii_protected_total", 0)),
        "extracted_iocs": all_iocs,
        "web_intel": all_intel,
        "evidence_ledger": all_ledger,
        "calls": per_call_sections,
        "summary_markdown": summary_markdown,
    }
