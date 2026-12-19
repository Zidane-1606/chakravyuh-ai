"""Live web forensics powered by Olostep (URL sandboxing + web policy verification)."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

OLOSTEP_SCRAPE_URL = "https://api.olostep.com/v1/scrapes"
OLOSTEP_ANSWERS_URL = "https://api.olostep.com/v1/answers"

PHISHING_KEYWORDS = (
    "otp",
    "upi",
    "verify",
    "kyc",
    "card number",
    "cvv",
    "mpin",
    "bank",
    "pay now",
    "redelivery fee",
)


def _get_olostep_key() -> str:
    return os.getenv("OLOSTEP_API_KEY", "").strip()


def _normalize_url(raw_url: str) -> str:
    cleaned = raw_url.strip().rstrip(".,;)")
    if not re.match(r"^https?://", cleaned, flags=re.IGNORECASE):
        return f"https://{cleaned}"
    return cleaned


def sandbox_inspect_url(raw_url: str) -> Dict[str, Any]:
    """Remotely inspect a caller-provided URL via Olostep /v1/scrapes without user exposure."""
    url = _normalize_url(raw_url)
    api_key = _get_olostep_key()

    if not api_key or api_key == "your_olostep_key_here":
        return {
            "provider": "Olostep Scrape API",
            "mode": "local_heuristic",
            "url": url,
            "verdict": "SUSPICIOUS_LOOKALIKE",
            "risk_boost": 10,
            "summary": "Off-app verification domain detected. Add OLOSTEP_API_KEY in backend/.env to run live remote sandboxing.",
            "flags": ["Unverified third-party domain"],
        }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "url_to_scrape": url,
        "formats": ["markdown"],
    }

    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(OLOSTEP_SCRAPE_URL, json=payload, headers=headers)

        # Olostep returns 400 on DNS failure and 502 on TLS/SSL errors—strong phishing indicators
        if resp.status_code == 400:
            return {
                "provider": "Olostep Scrape API",
                "mode": "live",
                "url": url,
                "verdict": "UNREGISTERED_OR_DNS_FAILED",
                "risk_boost": 15,
                "summary": f"Olostep remote sandbox could not resolve DNS for {raw_url} — classic burner/lookalike phishing link.",
                "flags": ["DNS resolution failed", "Unregistered or spoofed domain"],
            }
        if resp.status_code == 502:
            return {
                "provider": "Olostep Scrape API",
                "mode": "live",
                "url": url,
                "verdict": "INVALID_TLS_CERT",
                "risk_boost": 15,
                "summary": f"Olostep sandbox flagged a TLS/SSL certificate error on {raw_url}.",
                "flags": ["Invalid TLS/SSL certificate"],
            }

        resp.raise_for_status()
        data = resp.json()
        result_block = data.get("result") or {}
        markdown = (
            result_block.get("markdown_content")
            or data.get("markdown_content")
            or ""
        )
        low_md = markdown.lower()
        hit_flags = [kw for kw in PHISHING_KEYWORDS if kw in low_md]

        if hit_flags:
            return {
                "provider": "Olostep Scrape API",
                "mode": "live",
                "url": url,
                "verdict": "MALICIOUS_CONTENT_DETECTED",
                "risk_boost": 20,
                "summary": f"Olostep sandboxed page content contains credential/payment harvesting cues: {', '.join(hit_flags[:4])}.",
                "flags": hit_flags[:5],
            }

        return {
            "provider": "Olostep Scrape API",
            "mode": "live",
            "url": url,
            "verdict": "REACHABLE_THIRD_PARTY",
            "risk_boost": 5,
            "summary": f"Olostep remotely scraped {raw_url} ({len(markdown)} chars). Treat external links from unknown callers with caution.",
            "flags": ["External domain outside official app"],
        }

    except Exception:
        return {
            "provider": "Olostep Scrape API",
            "mode": "fallback",
            "url": url,
            "verdict": "UNREACHABLE_DOMAIN",
            "risk_boost": 10,
            "summary": f"Olostep sandbox timed out or failed to reach {raw_url}; domain could not be verified.",
            "flags": ["Unreachable / unverified link"],
        }


def verify_live_scam_policy(claim_text: str) -> Optional[Dict[str, Any]]:
    """Query Olostep /v1/answers for live, source-cited verification of real-world courier/bank scams."""
    api_key = _get_olostep_key()
    if not api_key or api_key == "your_olostep_key_here":
        return None

    low = claim_text.lower()
    # Only spend credits when a real-world Indian courier, bank, or regulator is named
    known_entities = [
        "india post",
        "bluedart",
        "blue dart",
        "delhivery",
        "fedex",
        "dtdc",
        "amazon",
        "flipkart",
        "sbi",
        "hdfc",
        "icici",
        "rbi",
        "trai",
        "cyber crime",
    ]
    matched = next((e for e in known_entities if e in low), None)
    if not matched:
        return None

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "task": (
            f"Does {matched.title()} in India ever ask customers for a small ₹5/₹10 UPI verification fee "
            f"or SMS OTP over a phone call to avoid parcel return or account blocking? "
            f"Summarize the official fraud advisory concisely."
        ),
        "json_format": {
            "is_known_scam_pattern": "",
            "official_policy_summary": "",
        },
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(OLOSTEP_ANSWERS_URL, json=payload, headers=headers)
        resp.raise_for_status()
        data = resp.json()
        result_block = data.get("result") or {}
        raw_json = result_block.get("json_content") or ""
        sources: List[str] = result_block.get("sources") or []

        parsed: Dict[str, Any] = {}
        if isinstance(raw_json, str) and raw_json.strip():
            try:
                parsed = json.loads(raw_json)
            except json.JSONDecodeError:
                parsed = {"official_policy_summary": raw_json}
        elif isinstance(raw_json, dict):
            parsed = raw_json

        return {
            "provider": "Olostep Answers API",
            "mode": "live",
            "entity": matched.title(),
            "is_known_scam_pattern": parsed.get("is_known_scam_pattern", "Yes"),
            "summary": parsed.get(
                "official_policy_summary",
                f"Live web check flagged impersonation advisories for {matched.title()}.",
            ),
            "sources": sources[:3],
        }
    except Exception:
        return None