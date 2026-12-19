"""Deterministic regex PII scrubber for Chakravyuh AI.

Wipes confidential user PII before LLM calls, WebSocket payloads, logs, or reports,
while preserving scammer IOCs (fake UPI handles, phishing URLs) when the caller speaks.
"""

import re
from typing import Dict, List

PATTERNS = [
    ("CARD", re.compile(r"\b(?:\d[ -]?){15}\d\b"), "<REDACTED_CARD>"),
    ("AADHAAR", re.compile(r"\b\d{4}[ -]?\d{4}[ -]?\d{4}\b"), "<REDACTED_AADHAAR>"),
    ("PAN", re.compile(r"(?i)\b[a-z]{5}\d{4}[a-z]\b"), "<REDACTED_PAN>"),
    ("IFSC", re.compile(r"(?i)\b[a-z]{4}0[a-z0-9]{6}\b"), "<REDACTED_IFSC>"),
    (
        "BANK_ACCOUNT",
        re.compile(r"(?i)(\b(?:a/c|ac|account|acc)(?:\s*(?:no\.?|number))?\s*(?:is|:|-)?\s*)\b\d{9,18}\b"),
        r"\1<REDACTED_ACCOUNT>",
    ),
    ("EMAIL", re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b"), "<REDACTED_EMAIL>"),
    ("UPI_ID", re.compile(r"\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}\b"), "<REDACTED_UPI>"),
    ("PHONE", re.compile(r"(?<!\w)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b"), "<REDACTED_PHONE>"),
    (
        "SECRET_CODE",
        re.compile(r"(?i)(\b(?:otp|code|pin|mpin|upi\s*pin|cvv|cvc|password|passcode)\s*(?:is|:|-)?\s*)\b\d{3,6}\b"),
        r"\1<REDACTED_SECRET>",
    ),
    (
        "SECRET_CODE",
        re.compile(r"(?i)\b\d{4,6}\b(?=\s*(?:is\s+(?:the|my)\s+)?(?:otp|pin|mpin|cvv|verification\s+code))"),
        "<REDACTED_SECRET>",
    ),
    (
        "ADDRESS",
        re.compile(
            r"(?i)\b(?:flat|house|h\.?\s*no\.?|plot|apt|apartment|sector|lane|road)\s+"
            r"[a-z0-9\-/,\s]{3,55}?(?:\b\d{6}\b|(?=[.!?\n]|$))"
        ),
        "<REDACTED_ADDRESS>",
    ),
]


def scrub_pii(text: str, sender: str = "user") -> Dict[str, object]:
    """Scrub private PII from both user and caller messages while preserving scammer UPI IOCs."""
    if not text:
        return {"redacted_text": "", "pii_redacted_count": 0, "redacted_types": []}

    redacted = text
    total_count = 0
    redacted_types: List[str] = []

    for label, pattern, replacement in PATTERNS:
        # Preserve caller UPI handles (e.g. scammer@okaxis) as forensic IOCs while scrubbing
        # all personal PII (phones, emails, accounts, cards, Aadhaar, PAN, IFSC, OTPs, addresses).
        if sender == "caller" and label == "UPI_ID":
            continue
        redacted, count = pattern.subn(replacement, redacted)
        if count > 0:
            total_count += count
            if label not in redacted_types:
                redacted_types.append(label)

    return {
        "redacted_text": redacted,
        "pii_redacted_count": total_count,
        "redacted_types": redacted_types,
    }