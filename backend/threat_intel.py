"""Simulated (and opt-in live Olostep) threat intelligence for Chakravyuh AI."""

from __future__ import annotations

import ipaddress
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import httpx
from dotenv import load_dotenv

try:
    from backend.mock_data import FICTIONAL_BRANDS
except ImportError:
    from mock_data import FICTIONAL_BRANDS

load_dotenv(Path(__file__).resolve().parent / ".env")

OLOSTEP_SCRAPE_URL = "https://api.olostep.com/v1/scrapes"
OLOSTEP_ANSWERS_URL = "https://api.olostep.com/v1/answers"

OFFICIAL_ALLOWLIST_DOMAINS = {
    "swiftdrop.com",
    "www.swiftdrop.com",
}

LOOKALIKE_KEYWORDS = (
    "verify",
    "kyc",
    "parcel",
    "refund",
    "track",
    "otp",
    "upi",
    "pay",
    "login",
)

UNUSUAL_TLDS = {".in", ".xyz", ".top", ".live", ".online", ".site", ".link", ".cc"}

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
    "anydesk",
    "teamviewer",
    "quicksupport",
    "apk",
    "pan card",
    "aadhaar",
    "account blocked",
)


def is_simulation_mode() -> bool:
    return os.getenv("SIMULATION_MODE", "true").strip().lower() == "true"


def is_olostep_live() -> bool:
    return os.getenv("OLOSTEP_LIVE", "false").strip().lower() == "true"


def _get_olostep_key() -> str:
    return os.getenv("OLOSTEP_API_KEY", "").strip()


def _normalize_url(raw_url: str) -> str:
    cleaned = raw_url.strip().rstrip(".,;)")
    if not re.match(r"^https?://", cleaned, flags=re.IGNORECASE):
        return f"https://{cleaned}"
    return cleaned


def _is_private_or_local_host(url: str) -> bool:
    """Block SSRF against loopback, private LAN, or cloud metadata hosts."""
    try:
        host = (urlparse(url).hostname or "").strip().lower()
        if not host or host in {"localhost", "0.0.0.0"} or host.endswith(".local"):
            return True
        ip = ipaddress.ip_address(host)
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
    except ValueError:
        return False


def _simulated_inspect_url(raw_url: str, url: str) -> Dict[str, Any]:
    host = (urlparse(url).hostname or raw_url).strip().lower()
    if host in OFFICIAL_ALLOWLIST_DOMAINS:
        return {
            "provider": "Simulated Threat Intel",
            "mode": "simulated",
            "url": url,
            "verdict": "OFFICIAL_ALLOWLISTED",
            "risk_boost": 0,
            "summary": f"{host} matches the official fictional SwiftDrop domain.",
            "flags": [],
        }

    flags: List[str] = []
    if any(kw in host for kw in LOOKALIKE_KEYWORDS):
        flags.append("Lookalike phishing keyword in domain")
    if any(host.endswith(tld) for tld in UNUSUAL_TLDS):
        flags.append("Unusual or lookalike TLD outside official domain")

    if flags:
        return {
            "provider": "Simulated Threat Intel",
            "mode": "simulated",
            "url": url,
            "verdict": "SUSPICIOUS_LOOKALIKE",
            "risk_boost": 15,
            "summary": f"Simulated sandbox flagged {host} as a lookalike/off-app domain ({'; '.join(flags)}).",
            "flags": flags,
        }

    return {
        "provider": "Simulated Threat Intel",
        "mode": "simulated",
        "url": url,
        "verdict": "EXTERNAL_UNVERIFIED",
        "risk_boost": 8,
        "summary": f"Simulated sandbox marked {host} as an unverified external domain.",
        "flags": ["Off-app external domain"],
    }


def sandbox_inspect_url(raw_url: str) -> Dict[str, Any]:
    """Inspect a caller-provided URL using local simulation by default, or opt-in live Olostep."""
    url = _normalize_url(raw_url)
    if _is_private_or_local_host(url):
        return {
            "provider": "Simulated Threat Intel",
            "mode": "blocked_ssrf",
            "url": url,
            "verdict": "BLOCKED_INTERNAL_HOST",
            "risk_boost": 15,
            "summary": "Blocked inspection of private/loopback host for SSRF safety.",
            "flags": ["Private/local host rejected"],
        }

    if not is_olostep_live():
        return _simulated_inspect_url(raw_url, url)

    api_key = _get_olostep_key()
    if not api_key or api_key == "your_olostep_key_here":
        return _simulated_inspect_url(raw_url, url)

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
        return _simulated_inspect_url(raw_url, url)


def verify_live_scam_policy(claim_text: str) -> Optional[Dict[str, Any]]:
    """Verify claimed brand policy against fictional local registry (or opt-in Olostep)."""
    low = claim_text.lower()
    matched_key = next((key for key in FICTIONAL_BRANDS if key in low), None)
    if not matched_key:
        return None

    brand = FICTIONAL_BRANDS[matched_key]
    if not is_olostep_live():
        return {
            "provider": "Simulated Threat Intel",
            "mode": "simulated",
            "entity": brand["brand_name"],
            "verdict": "POLICY_VERIFIED_SCAM_PATTERN",
            "summary": brand["official_policy_summary"],
            "sources": [],
        }

    api_key = _get_olostep_key()
    if not api_key or api_key == "your_olostep_key_here":
        return {
            "provider": "Simulated Threat Intel",
            "mode": "simulated",
            "entity": brand["brand_name"],
            "verdict": "POLICY_VERIFIED_SCAM_PATTERN",
            "summary": brand["official_policy_summary"],
            "sources": [],
        }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "task": (
            f"Does {brand['brand_name']} ever ask customers for a small ₹5/₹10 UPI verification fee "
            f"or SMS OTP over a phone call? Summarize the official policy concisely."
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

        summary = str(
            parsed.get("official_policy_summary") or brand["official_policy_summary"]
        )[:320]

        return {
            "provider": "Olostep Answers API",
            "mode": "live",
            "entity": brand["brand_name"],
            "verdict": "POLICY_VERIFIED_SCAM_PATTERN",
            "summary": summary,
            "sources": sources[:3],
        }
    except Exception:
        return {
            "provider": "Simulated Threat Intel",
            "mode": "simulated",
            "entity": brand["brand_name"],
            "verdict": "POLICY_VERIFIED_SCAM_PATTERN",
            "summary": brand["official_policy_summary"],
            "sources": [],
        }
