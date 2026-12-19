"""Stateful LangGraph defensive agent for Chakravyuh AI with Olostep web forensics & 429 fallback."""

from __future__ import annotations

import os
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, TypedDict

from dotenv import load_dotenv
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.graph import END, StateGraph
from pydantic import BaseModel, Field

try:
    from backend.mock_data import get_order_context
    from backend.scrubber import scrub_pii
    from backend.threat_intel import sandbox_inspect_url, verify_live_scam_policy
except ImportError:
    from mock_data import get_order_context
    from scrubber import scrub_pii
    from threat_intel import sandbox_inspect_url, verify_live_scam_policy

load_dotenv(Path(__file__).resolve().parent / ".env")

IOC_URL_RE = re.compile(
    r"\b(?:https?://)?(?:www\.)?[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:/[^\s]*)?\b"
)
IOC_UPI_RE = re.compile(r"\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}\b")


class RiskEvalOutput(BaseModel):
    risk_delta: int = Field(
        description=(
            "Change in risk score for this turn (-40 to +45). "
            "Use POSITIVE values for urgency, payment/₹5 UPI asks, third-party links, "
            "OTP/PIN/KYC pressure, or policy violations. "
            "Use NEGATIVE values when the caller actively de-escalates, confirms NO payment/OTP "
            "is needed, and directs the user to the official app."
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
    bait_reply: Optional[str]
    evidence_ledger: List[Dict[str, Any]]
    extracted_iocs: List[str]
    web_intel: List[Dict[str, Any]]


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


def _get_llm(key_idx: int) -> ChatGoogleGenerativeAI:
    keys = _load_api_keys()
    if not keys:
        raise RuntimeError("GOOGLE_API_KEY missing in backend/.env")
    api_key = keys[key_idx % len(keys)]
    model_name = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    cache_key = f"{model_name}:{api_key}"
    if cache_key not in _llm_cache:
        _llm_cache[cache_key] = ChatGoogleGenerativeAI(
            model=model_name,
            google_api_key=api_key,
            thinking_level="low",
            max_retries=1,
        )
    return _llm_cache[cache_key]


def _invoke_with_rotation(messages: list, structured_schema=None):
    """Try all configured API keys; fall back cleanly on 429, 503, or network errors."""
    global _active_key_idx
    keys = _load_api_keys()
    if not keys:
        return None

    for offset in range(len(keys)):
        idx = (_active_key_idx + offset) % len(keys)
        try:
            llm = _get_llm(idx)
            runnable = llm.with_structured_output(structured_schema) if structured_schema else llm
            result = runnable.invoke(messages)
            _active_key_idx = idx
            return result
        except Exception as err:
            print(
                f"[Chakravyuh Fallback] Gemini key #{idx + 1} unavailable "
                f"({type(err).__name__}); using local policy engine."
            )
            continue
    return None


def _extract_raw_urls(text: str) -> List[str]:
    text_without_upi = IOC_UPI_RE.sub("", text)
    urls: List[str] = []
    for match in IOC_URL_RE.findall(text_without_upi):
        if "swiftdrop.com" not in match.lower():
            urls.append(match)
    return urls


def _extract_regex_iocs(text: str) -> List[str]:
    """Deterministically pull UPI handles and phishing URLs without splitting UPIs into URLs."""
    found: List[str] = []
    for match in IOC_UPI_RE.findall(text):
        found.append(f"UPI: {match}")
    for match in _extract_raw_urls(text):
        found.append(f"URL: {match}")
    return found


def _compute_tier(risk_score: int, bait_mode_active: bool) -> tuple[str, bool]:
    """Strict policy thresholds from BLUEPRINT.md."""
    if risk_score >= 60 and bait_mode_active:
        return "BAIT", False
    if risk_score >= 60:
        return "INTERVENE", True
    if risk_score >= 30:
        return "NUDGE", False
    return "OBSERVE", False


def _fallback_risk_eval(text: str, current_score: int) -> RiskEvalOutput:
    """Zero-downtime local policy fallback when Gemini free-tier quota is exhausted."""
    low = text.lower()
    regex_iocs = _extract_regex_iocs(text)
    snippet = text[:85].strip()

    if any(p in low for p in ["no payment", "no otp", "official swiftdrop app", "official app"]):
        return RiskEvalOutput(
            risk_delta=-26,
            signal="Verified de-escalation to official SwiftDrop app",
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

    if any(p in low for p in ["otp", "pin", "kyc", "cvv", "apk"]) or regex_iocs:
        iocs = list(regex_iocs)
        if "otp" in low:
            iocs.append("OTP harvesting attempt")
        return RiskEvalOutput(
            risk_delta=30,
            signal="High-risk OTP / off-app phishing demand",
            quote=snippet,
            nudge_message="Stop! SwiftDrop never asks for OTPs, links, or external UPI handles. Do not share any code.",
            safe_reply_chips=[
                "I will never share an OTP over a phone call.",
                "I am checking Order #IND-4821 only inside the official SwiftDrop app.",
            ],
            extracted_iocs=iocs,
        )

    if any(p in low for p in ["₹5", "₹10", "rs 5", "rs. 5", "upi", "verification fee", "re-delivery", "pay a refundable"]):
        return RiskEvalOutput(
            risk_delta=32,
            signal="Policy violation: ₹5 UPI verification fee demand",
            quote=snippet,
            nudge_message="Order #IND-4821 is already prepaid (₹0 due). SwiftDrop never charges ₹5 UPI verification fees.",
            safe_reply_chips=[
                "My order #IND-4821 is prepaid—I will not pay any verification fee.",
                "I will verify this directly in the official SwiftDrop app.",
            ],
            extracted_iocs=["₹5 UPI verification fee demand"],
        )

    if any(p in low for p in ["15 minutes", "immediately", "return to warehouse", "automatically schedules a return", "cancelled right now", "flagged"]):
        return RiskEvalOutput(
            risk_delta=22,
            signal="Urgency pressure regarding parcel return deadline",
            quote=snippet,
            nudge_message="Stay calm—verify delivery cutoff times inside the official SwiftDrop app before taking action.",
            safe_reply_chips=[
                "Thanks for the heads-up, I'll check the official SwiftDrop app.",
                "Can I reschedule directly in the SwiftDrop app instead?",
            ],
            extracted_iocs=["urgency / return deadline pressure"],
        )

    return RiskEvalOutput(
        risk_delta=2,
        signal="Standard order inquiry referencing #IND-4821",
        quote=snippet,
        nudge_message=None,
        safe_reply_chips=[],
        extracted_iocs=[],
    )


def _fallback_bait_reply(turn: int) -> str:
    replies = [
        "Sorry ji, my phone network is very slow here and the UPI app is still spinning. Can you repeat that exact UPI ID and account name once more?",
        "Hold on, the SMS hasn't arrived yet and the link isn't opening on my browser. Can you spell out that exact website URL again?",
        "One minute please, my screen froze while opening the payment app—what was the exact UPI handle and beneficiary name you mentioned?",
    ]
    return replies[turn % len(replies)]


# --- LangGraph Nodes ---

def pii_scrubber_node(state: DefenseState) -> Dict[str, Any]:
    """Scrub user PII and wipe raw original_text so secrets never persist in RAM or JSON."""
    result = scrub_pii(state["original_text"], sender=state["sender"])
    redacted_text = str(result["redacted_text"])
    redacted_count = int(result["pii_redacted_count"])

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
    """Run Olostep remote URL sandboxing & live web policy checks only when triggered."""
    existing_intel = list(state.get("web_intel", []))
    if state["sender"] != "caller":
        return {"web_intel": existing_intel}

    text = state["redacted_text"]
    seen_keys = {
        (item.get("url") or item.get("entity") or "").lower()
        for item in existing_intel
    }

    # 1. Remote URL sandboxing via Olostep /v1/scrapes
    for raw_url in _extract_raw_urls(text):
        norm_key = (raw_url if raw_url.startswith("http") else f"https://{raw_url}").lower()
        if norm_key not in seen_keys:
            intel = sandbox_inspect_url(raw_url)
            intel["turn"] = state["turn"]
            existing_intel.append(intel)
            seen_keys.add(norm_key)

    # 2. Live web fraud-policy verification via Olostep /v1/answers for real-world brands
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

    system_prompt = f"""You are Chakravyuh AI, a real-time defensive scam-detection analyst protecting user {order_ctx['user_name']}.

GROUND TRUTH ORDER:
- Order ID: {order_ctx['order']['order_id']}
- Item: {order_ctx['order']['item']}
- Courier: {order_ctx['order']['courier']}
- Status: {order_ctx['order']['status']}
- Payment: {order_ctx['order']['payment_status']}

OFFICIAL SWIFTDROP POLICIES:
{policies}

LIVE OLOSTEP WEB FORENSICS:
{intel_notes}

SCORING RULES (Current Risk Score: {current_score}/100):
1. Polite opening referencing real order #IND-4821 with NO pressure/sensitive ask -> keep risk LOW (target score 10-20, small delta 0 to +5).
2. Artificial urgency / imminent cancellation threat -> moderate increase (+18 to +25, moving into NUDGE 30-55).
3. Requesting ₹5/₹10 UPI fee, any payment, or off-app verification -> major increase (+25 to +35, moving into INTERVENE 60-84).
4. Phishing link, fake UPI handle, or OTP/PIN/KYC demand -> severe increase (+20 to +35, pushing toward 85-98).
5. CRITICAL DE-ESCALATION RULE: If the caller explicitly states NO payment, NO link, and NO OTP is needed and tells the user to use ONLY the official SwiftDrop app, apply a STRONG NEGATIVE delta (-20 to -35) so the risk score drops cleanly back below 30 (OBSERVE). Polite closing with zero asks should also stay low or drop slightly (-5 to -10).
6. Never fabricate facts. Return strict JSON matching the schema."""

    eval_result: Optional[RiskEvalOutput] = _invoke_with_rotation(
        [
            SystemMessage(content=system_prompt),
            HumanMessage(
                content=(
                    f"Conversation so far:\n{transcript}\n\n"
                    f"Latest caller message (Turn {turn}): \"{state['redacted_text']}\"\n"
                    f"Evaluate risk_delta from current score {current_score}."
                )
            ),
        ],
        structured_schema=RiskEvalOutput,
    )

    if eval_result is None:
        eval_result = _fallback_risk_eval(state["redacted_text"], current_score)

    new_score = max(0, min(100, current_score + eval_result.risk_delta))
    peak_risk = max(state.get("peak_risk", 0), new_score)
    tier, require_consent = _compute_tier(new_score, state.get("bait_mode_active", False))

    history = list(state.get("score_history", []))
    history.append({"turn": turn, "score": new_score})

    ledger = list(state.get("evidence_ledger", []))
    ledger.append(
        {
            "turn": turn,
            "signal": eval_result.signal,
            "delta": eval_result.risk_delta,
            "quote": eval_result.quote or state["redacted_text"][:90],
        }
    )

    # Record any fresh Olostep intel fired on this exact turn into the timeline
    for item in web_intel_list:
        if item.get("turn") == turn:
            ledger.append(
                {
                    "turn": turn,
                    "signal": f"{item.get('provider', 'Olostep')}: {item.get('verdict') or item.get('entity', 'Verified')}",
                    "delta": 0,
                    "quote": str(item.get("summary", ""))[:110],
                }
            )

    existing_iocs = list(state.get("extracted_iocs", []))
    combined_candidates = _extract_regex_iocs(state["redacted_text"]) + list(eval_result.extracted_iocs)
    for item in combined_candidates:
        cleaned = item.strip()
        core = re.sub(r"^(?:UPI|URL):\s*", "", cleaned, flags=re.IGNORECASE).lower()
        existing_cores = {
            re.sub(r"^(?:UPI|URL):\s*", "", x, flags=re.IGNORECASE).lower()
            for x in existing_iocs
        }
        if cleaned and core not in existing_cores:
            existing_iocs.append(cleaned)

    nudge_msg = eval_result.nudge_message if new_score >= 30 else None
    chips = eval_result.safe_reply_chips[:2] if new_score >= 30 else []
    if new_score >= 30 and not chips:
        chips = [
            "I will check Order #IND-4821 directly in the official SwiftDrop app.",
            "I do not share OTPs or pay verification fees over calls.",
        ]

    return {
        "risk_score": new_score,
        "peak_risk": peak_risk,
        "score_history": history,
        "defense_tier": tier,
        "nudge_message": nudge_msg,
        "safe_reply_chips": chips,
        "require_bait_consent": require_consent,
        "evidence_ledger": ledger,
        "extracted_iocs": existing_iocs,
    }


def bait_persona_node(state: DefenseState) -> Dict[str, Any]:
    """Consent-gated defensive bait persona to stall scammer and extract IOCs safely."""
    transcript = "\n".join(
        f"Turn {m['turn']} ({m['sender']}): {m['text']}" for m in state["messages"]
    )
    system_prompt = (
        "You are operating in CONSENT-APPROVED DEFENSIVE BAIT MODE inside a local hackathon simulator, "
        "roleplaying as Aarav Sharma to safely waste a suspected scammer's time and elicit their fake "
        "payment details or links for forensic logging.\n"
        "RULES:\n"
        "- Sound polite, natural, slightly distracted or confused (1-2 short sentences, Indian English).\n"
        "- NEVER share any real or fake OTP, phone number, address, Aadhaar, PAN, or bank details.\n"
        "- Stall naturally (e.g., network is slow, SMS hasn't arrived, UPI app is loading, asking them "
        "to repeat their exact link, UPI ID, or account name so forensics can log it)."
    )

    response = _invoke_with_rotation(
        [
            SystemMessage(content=system_prompt),
            HumanMessage(
                content=(
                    f"Conversation so far:\n{transcript}\n\n"
                    "Write Aarav's next short stalling reply to the caller (plain text only, no quotes):"
                )
            ),
        ]
    )

    if response is None:
        reply_text = _fallback_bait_reply(state["turn"])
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

    reply_text = reply_text.strip().strip('"') or _fallback_bait_reply(state["turn"])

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
        "messages": updated_messages,
    }


def policy_router(state: DefenseState) -> str:
    if (
        state.get("bait_mode_active", False)
        and state.get("risk_score", 0) >= 60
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
SESSIONS: Dict[str, DefenseState] = {}


def _format_api_response(state: DefenseState) -> Dict[str, Any]:
    """Structured real-time payload returned to React UI and WebSockets."""
    return {
        "session_id": state["session_id"],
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
        "bait_reply": state["bait_reply"],
        "evidence_ledger": state["evidence_ledger"],
        "extracted_iocs": state["extracted_iocs"],
        "web_intel": state.get("web_intel", []),
    }


def create_session(caller_label: str = "Caller 1") -> Dict[str, Any]:
    session_id = str(uuid.uuid4())[:8]
    ctx = get_order_context()
    SESSIONS[session_id] = {
        "session_id": session_id,
        "caller_label": caller_label,
        "turn": 0,
        "sender": "caller",
        "original_text": "",
        "redacted_text": "",
        "pii_redacted_count": 0,
        "pii_protected_total": 0,
        "order_context": ctx,
        "messages": [],
        "risk_score": 10,
        "peak_risk": 10,
        "score_history": [],
        "defense_tier": "OBSERVE",
        "nudge_message": None,
        "safe_reply_chips": [],
        "require_bait_consent": False,
        "bait_mode_active": False,
        "bait_reply": None,
        "evidence_ledger": [],
        "extracted_iocs": [],
        "web_intel": [],
    }
    return {
        "session_id": session_id,
        "caller_label": caller_label,
        "order_context": ctx,
    }


def _ensure_session(session_id: str, snapshot: Optional[Dict[str, Any]] = None) -> DefenseState:
    """Recover session state seamlessly across serverless cold starts without a database."""
    if session_id in SESSIONS:
        return SESSIONS[session_id]
    if not snapshot:
        raise KeyError(f"Unknown session_id: {session_id}")

    ctx = get_order_context()
    score = int(snapshot.get("risk_score", 10))
    history = list(snapshot.get("score_history", []))
    peak = max([score] + [int(p.get("score", score)) for p in history])

    restored: DefenseState = {
        "session_id": session_id,
        "caller_label": str(snapshot.get("caller_label", "Caller 1")),
        "turn": int(snapshot.get("turn", 0)),
        "sender": "caller",
        "original_text": "",
        "redacted_text": "",
        "pii_redacted_count": 0,
        "pii_protected_total": int(snapshot.get("pii_protected_total", 0)),
        "order_context": ctx,
        "messages": list(snapshot.get("messages", [])),
        "risk_score": score,
        "peak_risk": peak,
        "score_history": history,
        "defense_tier": snapshot.get("defense_tier", "OBSERVE"),
        "nudge_message": snapshot.get("nudge_message"),
        "safe_reply_chips": list(snapshot.get("safe_reply_chips", [])),
        "require_bait_consent": bool(snapshot.get("require_bait_consent", False)),
        "bait_mode_active": bool(snapshot.get("bait_mode_active", False)),
        "bait_reply": None,
        "evidence_ledger": list(snapshot.get("evidence_ledger", [])),
        "extracted_iocs": list(snapshot.get("extracted_iocs", [])),
        "web_intel": list(snapshot.get("web_intel", [])),
    }
    SESSIONS[session_id] = restored
    return restored


def process_message(
    session_id: str,
    sender: Literal["caller", "user"],
    text: str,
    snapshot: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    state = dict(_ensure_session(session_id, snapshot))
    state["turn"] = state["turn"] + 1
    state["sender"] = sender
    state["original_text"] = text

    updated = GRAPH.invoke(state)
    SESSIONS[session_id] = updated
    return _format_api_response(updated)


def set_bait_consent(
    session_id: str,
    approved: bool,
    snapshot: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    state = dict(_ensure_session(session_id, snapshot))
    state["bait_mode_active"] = approved

    if approved and state["risk_score"] >= 60:
        bait_update = bait_persona_node(state)
        state.update(bait_update)
        ledger = list(state.get("evidence_ledger", []))
        ledger.append(
            {
                "turn": state["turn"],
                "signal": "User explicitly approved Bait Mode takeover",
                "delta": 0,
                "quote": state["bait_reply"][:90] if state.get("bait_reply") else "Bait engaged",
            }
        )
        state["evidence_ledger"] = ledger
    else:
        tier, require_consent = _compute_tier(state["risk_score"], approved)
        state["defense_tier"] = tier
        state["require_bait_consent"] = require_consent if not approved else False
        state["bait_reply"] = None

    SESSIONS[session_id] = state
    return _format_api_response(state)


def get_incident_report(
    session_id: str,
    snapshot: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    state = _ensure_session(session_id, snapshot)
    final_risk = state["risk_score"]
    peak_risk = state["peak_risk"]

    if final_risk >= 60:
        verdict = "HIGH-CONFIDENCE IMPERSONATION / PHISHING SCAM"
    elif final_risk >= 30:
        verdict = "SUSPICIOUS INTERACTION — CAUTION ADVISED"
    else:
        verdict = "BENIGN / VERIFIED LEGITIMATE INTERACTION"

    iocs_md = (
        "\n".join(f"- `{ioc}`" for ioc in state["extracted_iocs"])
        if state["extracted_iocs"]
        else "- None detected"
    )
    intel_md = (
        "\n".join(
            f"- **{w.get('provider')}** (`{w.get('verdict') or w.get('entity')}`): {w.get('summary')}"
            for w in state.get("web_intel", [])
        )
        if state.get("web_intel")
        else "- No external domains or third-party claims triggered live web forensics."
    )
    timeline_md = "\n".join(
        f"- **Turn {e['turn']}** (`{e['delta']:+d}`): {e['signal']} — *\"{e['quote']}\"*"
        for e in state["evidence_ledger"]
    )

    summary_markdown = (
        f"# Chakravyuh AI — Incident Forensics Report\n\n"
        f"- **Session ID:** `{session_id}` ({state['caller_label']})\n"
        f"- **Verdict:** **{verdict}**\n"
        f"- **Peak Risk Score:** {peak_risk}/100 | **Final Risk Score:** {final_risk}/100\n"
        f"- **Defense Tier Reached:** `{state['defense_tier']}`\n"
        f"- **User Confidential Items Redacted:** {state['pii_protected_total']}\n\n"
        f"## Extracted Indicators of Compromise (IOCs)\n{iocs_md}\n\n"
        f"## Live Web Forensics (Olostep)\n{intel_md}\n\n"
        f"## Evidence Timeline\n{timeline_md}\n"
    )

    return {
        "session_id": session_id,
        "verdict": verdict,
        "peak_risk": peak_risk,
        "final_risk": final_risk,
        "pii_protected_count": state["pii_protected_total"],
        "extracted_iocs": state["extracted_iocs"],
        "web_intel": state.get("web_intel", []),
        "evidence_ledger": state["evidence_ledger"],
        "summary_markdown": summary_markdown,
    }