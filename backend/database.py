"""SQLite persistence layer for Chakravyuh AI sessions, settings, and custom scenarios."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

_LOCAL_DB = Path(__file__).resolve().parent / "chakravyuh.db"


def _get_db_path() -> Path:
    try:
        _LOCAL_DB.parent.mkdir(parents=True, exist_ok=True)
        return _LOCAL_DB
    except OSError:
        return Path("/tmp/chakravyuh.db")


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(_get_db_path()), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _compute_verdict(risk_score: int) -> str:
    if risk_score >= 60:
        return "HIGH-CONFIDENCE IMPERSONATION / PHISHING SCAM"
    if risk_score >= 30:
        return "SUSPICIOUS INTERACTION — CAUTION ADVISED"
    return "BENIGN / VERIFIED LEGITIMATE INTERACTION"


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                caller_label TEXT NOT NULL,
                turn INTEGER NOT NULL DEFAULT 0,
                risk_score INTEGER NOT NULL DEFAULT 10,
                peak_risk INTEGER NOT NULL DEFAULT 10,
                defense_tier TEXT NOT NULL DEFAULT 'OBSERVE',
                pii_protected_total INTEGER NOT NULL DEFAULT 0,
                bait_mode_active INTEGER NOT NULL DEFAULT 0,
                verdict TEXT NOT NULL,
                state_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                nudge_threshold INTEGER NOT NULL DEFAULT 30,
                intervene_threshold INTEGER NOT NULL DEFAULT 60,
                pii_scrubber_enabled INTEGER NOT NULL DEFAULT 1,
                web_intel_enabled INTEGER NOT NULL DEFAULT 1,
                auto_bait_prompt INTEGER NOT NULL DEFAULT 1,
                custom_rules_json TEXT NOT NULL DEFAULT '[]',
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scenarios (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                turns_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        existing = conn.execute("SELECT id FROM settings WHERE id = 1").fetchone()
        if not existing:
            conn.execute(
                """
                INSERT INTO settings (
                    id, nudge_threshold, intervene_threshold,
                    pii_scrubber_enabled, web_intel_enabled, auto_bait_prompt,
                    custom_rules_json, updated_at
                ) VALUES (1, 30, 60, 1, 1, 1, '[]', ?)
                """,
                (_utc_now(),),
            )
        conn.commit()


def save_session(state: Dict[str, Any]) -> None:
    init_db()
    now = _utc_now()
    session_id = state["session_id"]
    risk_score = int(state.get("risk_score", 10))
    peak_risk = int(state.get("peak_risk", risk_score))
    verdict = _compute_verdict(risk_score)
    state_json = json.dumps(state, ensure_ascii=False)

    with _connect() as conn:
        existing = conn.execute(
            "SELECT created_at FROM sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
        created_at = existing["created_at"] if existing else now
        conn.execute(
            """
            INSERT INTO sessions (
                session_id, caller_label, turn, risk_score, peak_risk,
                defense_tier, pii_protected_total, bait_mode_active,
                verdict, state_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                caller_label = excluded.caller_label,
                turn = excluded.turn,
                risk_score = excluded.risk_score,
                peak_risk = excluded.peak_risk,
                defense_tier = excluded.defense_tier,
                pii_protected_total = excluded.pii_protected_total,
                bait_mode_active = excluded.bait_mode_active,
                verdict = excluded.verdict,
                state_json = excluded.state_json,
                updated_at = excluded.updated_at
            """,
            (
                session_id,
                str(state.get("caller_label", "Caller 1")),
                int(state.get("turn", 0)),
                risk_score,
                peak_risk,
                str(state.get("defense_tier", "OBSERVE")),
                int(state.get("pii_protected_total", 0)),
                1 if state.get("bait_mode_active") else 0,
                verdict,
                state_json,
                created_at,
                now,
            ),
        )
        conn.commit()


def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    init_db()
    with _connect() as conn:
        row = conn.execute(
            "SELECT state_json, created_at, updated_at FROM sessions WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        if not row:
            return None
        data = json.loads(row["state_json"])
        data["created_at"] = row["created_at"]
        data["updated_at"] = row["updated_at"]
        return data


def list_sessions(
    limit: int = 50,
    search: str = "",
    tier: str = "",
) -> List[Dict[str, Any]]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            """
            SELECT session_id, caller_label, turn, risk_score, peak_risk,
                   defense_tier, pii_protected_total, bait_mode_active,
                   verdict, state_json, created_at, updated_at
            FROM sessions
            ORDER BY updated_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()

    results: List[Dict[str, Any]] = []
    q = search.strip().lower()
    tier_filter = tier.strip().upper()

    for row in rows:
        if tier_filter and row["defense_tier"].upper() != tier_filter:
            continue
        state = json.loads(row["state_json"])
        iocs = state.get("extracted_iocs", [])
        if q:
            haystack = " ".join(
                [
                    row["session_id"],
                    row["caller_label"],
                    row["verdict"],
                    " ".join(iocs),
                ]
            ).lower()
            if q not in haystack:
                continue
        results.append(
            {
                "session_id": row["session_id"],
                "caller_label": row["caller_label"],
                "turn": row["turn"],
                "risk_score": row["risk_score"],
                "peak_risk": row["peak_risk"],
                "defense_tier": row["defense_tier"],
                "pii_protected_total": row["pii_protected_total"],
                "bait_mode_active": bool(row["bait_mode_active"]),
                "verdict": row["verdict"],
                "ioc_count": len(iocs),
                "extracted_iocs": iocs,
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
            }
        )
    return results


def delete_session(session_id: str) -> bool:
    init_db()
    with _connect() as conn:
        cur = conn.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))
        conn.commit()
        return cur.rowcount > 0


def get_dashboard_stats() -> Dict[str, Any]:
    init_db()
    sessions = list_sessions(limit=200)
    active_sessions = [s for s in sessions if s["turn"] > 0]
    total_sessions = len(active_sessions)
    scams_blocked = sum(1 for s in active_sessions if s["peak_risk"] >= 60)
    genuine_cleared = sum(
        1 for s in active_sessions if s["risk_score"] < 30 and s["peak_risk"] < 60
    )
    bait_activations = sum(1 for s in active_sessions if s["bait_mode_active"])
    pii_protected = sum(s["pii_protected_total"] for s in active_sessions)

    all_iocs: set[str] = set()
    for s in active_sessions:
        for ioc in s.get("extracted_iocs", []):
            all_iocs.add(ioc)

    avg_peak_risk = (
        round(sum(s["peak_risk"] for s in active_sessions) / total_sessions)
        if total_sessions
        else 0
    )

    return {
        "total_sessions": total_sessions,
        "scams_blocked": scams_blocked,
        "genuine_cleared": genuine_cleared,
        "bait_activations": bait_activations,
        "pii_protected_total": pii_protected,
        "unique_iocs_count": len(all_iocs),
        "avg_peak_risk": avg_peak_risk,
        "recent_sessions": active_sessions[:6],
    }


def get_all_intel() -> Dict[str, Any]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            """
            SELECT session_id, caller_label, defense_tier, risk_score, peak_risk,
                   state_json, updated_at
            FROM sessions
            WHERE turn > 0
            ORDER BY updated_at DESC
            LIMIT 100
            """
        ).fetchall()

    ioc_records: List[Dict[str, Any]] = []
    web_intel_records: List[Dict[str, Any]] = []

    for row in rows:
        state = json.loads(row["state_json"])
        for ioc in state.get("extracted_iocs", []):
            ioc_records.append(
                {
                    "ioc": ioc,
                    "session_id": row["session_id"],
                    "caller_label": row["caller_label"],
                    "defense_tier": row["defense_tier"],
                    "peak_risk": row["peak_risk"],
                    "updated_at": row["updated_at"],
                }
            )
        for intel in state.get("web_intel", []):
            web_intel_records.append(
                {
                    **intel,
                    "session_id": row["session_id"],
                    "caller_label": row["caller_label"],
                    "updated_at": row["updated_at"],
                }
            )

    return {
        "ioc_records": ioc_records,
        "web_intel_records": web_intel_records,
    }


def get_settings() -> Dict[str, Any]:
    init_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM settings WHERE id = 1").fetchone()
        return {
            "nudge_threshold": row["nudge_threshold"],
            "intervene_threshold": row["intervene_threshold"],
            "pii_scrubber_enabled": bool(row["pii_scrubber_enabled"]),
            "web_intel_enabled": bool(row["web_intel_enabled"]),
            "auto_bait_prompt": bool(row["auto_bait_prompt"]),
            "custom_rules": json.loads(row["custom_rules_json"] or "[]"),
            "updated_at": row["updated_at"],
        }


def update_settings(payload: Dict[str, Any]) -> Dict[str, Any]:
    init_db()
    current = get_settings()
    nudge = max(10, min(55, int(payload.get("nudge_threshold", current["nudge_threshold"]))))
    intervene = max(
        nudge + 10,
        min(90, int(payload.get("intervene_threshold", current["intervene_threshold"]))),
    )
    pii_enabled = bool(payload.get("pii_scrubber_enabled", current["pii_scrubber_enabled"]))
    web_enabled = bool(payload.get("web_intel_enabled", current["web_intel_enabled"]))
    auto_bait = bool(payload.get("auto_bait_prompt", current["auto_bait_prompt"]))
    custom_rules = payload.get("custom_rules", current["custom_rules"])
    if not isinstance(custom_rules, list):
        custom_rules = current["custom_rules"]

    now = _utc_now()
    with _connect() as conn:
        conn.execute(
            """
            UPDATE settings SET
                nudge_threshold = ?,
                intervene_threshold = ?,
                pii_scrubber_enabled = ?,
                web_intel_enabled = ?,
                auto_bait_prompt = ?,
                custom_rules_json = ?,
                updated_at = ?
            WHERE id = 1
            """,
            (
                nudge,
                intervene,
                1 if pii_enabled else 0,
                1 if web_enabled else 0,
                1 if auto_bait else 0,
                json.dumps(custom_rules, ensure_ascii=False),
                now,
            ),
        )
        conn.commit()
    return get_settings()


def list_custom_scenarios() -> List[Dict[str, Any]]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM scenarios ORDER BY created_at DESC"
        ).fetchall()
    return [
        {
            "id": row["id"],
            "label": row["label"],
            "title": row["title"],
            "description": row["description"],
            "turns": json.loads(row["turns_json"]),
            "created_at": row["created_at"],
            "is_custom": True,
        }
        for row in rows
    ]


def create_custom_scenario(
    label: str, title: str, description: str, turns: List[str]
) -> Dict[str, Any]:
    init_db()
    scenario_id = f"custom-{str(uuid.uuid4())[:6]}"
    now = _utc_now()
    clean_turns = [t.strip() for t in turns if t.strip()]
    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO scenarios (id, label, title, description, turns_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                scenario_id,
                label.strip(),
                title.strip(),
                description.strip(),
                json.dumps(clean_turns, ensure_ascii=False),
                now,
            ),
        )
        conn.commit()
    return {
        "id": scenario_id,
        "label": label.strip(),
        "title": title.strip(),
        "description": description.strip(),
        "turns": clean_turns,
        "created_at": now,
        "is_custom": True,
    }


def delete_custom_scenario(scenario_id: str) -> bool:
    init_db()
    with _connect() as conn:
        cur = conn.execute("DELETE FROM scenarios WHERE id = ?", (scenario_id,))
        conn.commit()
        return cur.rowcount > 0
