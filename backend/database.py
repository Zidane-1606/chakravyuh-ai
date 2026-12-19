"""SQLite persistence layer for Chakravyuh AI sessions, settings, and custom scenarios."""

from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

_LOCAL_DB = Path(__file__).resolve().parent / "chakravyuh.db"


def _get_db_path() -> Path:
    override = os.getenv("CHAKRAVYUH_DB_PATH", "").strip()
    if override:
        p = Path(override)
        p.parent.mkdir(parents=True, exist_ok=True)
        return p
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


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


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
                bait_ever_activated INTEGER NOT NULL DEFAULT 0,
                ioc_list_json TEXT NOT NULL DEFAULT '[]',
                verdict TEXT NOT NULL,
                state_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        # Migrate existing DBs safely if new columns are missing
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(sessions)").fetchall()
        }
        if "bait_ever_activated" not in cols:
            conn.execute(
                "ALTER TABLE sessions ADD COLUMN bait_ever_activated INTEGER NOT NULL DEFAULT 0"
            )
        if "ioc_list_json" not in cols:
            conn.execute(
                "ALTER TABLE sessions ADD COLUMN ioc_list_json TEXT NOT NULL DEFAULT '[]'"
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


def _has_historical_bait(state: Dict[str, Any]) -> bool:
    if state.get("bait_mode_active") or state.get("bait_auto_disengaged"):
        return True
    if int(state.get("bait_turns", 0)) > 0:
        return True
    for c in state.get("calls", {}).values():
        if (
            c.get("bait_mode_active")
            or c.get("bait_auto_disengaged")
            or int(c.get("bait_turns", 0)) > 0
        ):
            return True
    return False


def save_session(state: Dict[str, Any]) -> None:
    init_db()
    now = _utc_now()
    session_id = state["session_id"]
    risk_score = int(state.get("risk_score", 10))
    peak_risk = int(state.get("peak_risk", risk_score))
    verdict = _compute_verdict(peak_risk)
    state_json = json.dumps(state, ensure_ascii=False)
    iocs_json = json.dumps(list(state.get("extracted_iocs", [])), ensure_ascii=False)
    bait_ever = 1 if _has_historical_bait(state) else 0

    with _connect() as conn:
        existing = conn.execute(
            "SELECT created_at, bait_ever_activated FROM sessions WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        created_at = existing["created_at"] if existing else now
        if existing and existing["bait_ever_activated"]:
            bait_ever = 1
        conn.execute(
            """
            INSERT INTO sessions (
                session_id, caller_label, turn, risk_score, peak_risk,
                defense_tier, pii_protected_total, bait_mode_active,
                bait_ever_activated, ioc_list_json,
                verdict, state_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                caller_label = excluded.caller_label,
                turn = excluded.turn,
                risk_score = excluded.risk_score,
                peak_risk = excluded.peak_risk,
                defense_tier = excluded.defense_tier,
                pii_protected_total = excluded.pii_protected_total,
                bait_mode_active = excluded.bait_mode_active,
                bait_ever_activated = MAX(sessions.bait_ever_activated, excluded.bait_ever_activated),
                ioc_list_json = excluded.ioc_list_json,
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
                bait_ever,
                iocs_json,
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


def _build_session_where(search: str, tier: str) -> tuple[str, List[Any]]:
    clauses: List[str] = []
    params: List[Any] = []

    tier_filter = tier.strip().upper()
    if tier_filter:
        clauses.append("UPPER(defense_tier) = ?")
        params.append(tier_filter)

    q = search.strip().lower()
    if q:
        like = f"%{_escape_like(q)}%"
        clauses.append(
            "("
            "LOWER(session_id) LIKE ? ESCAPE '\\' OR "
            "LOWER(caller_label) LIKE ? ESCAPE '\\' OR "
            "LOWER(verdict) LIKE ? ESCAPE '\\' OR "
            "LOWER(ioc_list_json) LIKE ? ESCAPE '\\'"
            ")"
        )
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where_sql, params


def list_sessions_paginated(
    limit: int = 50,
    offset: int = 0,
    search: str = "",
    tier: str = "",
) -> Dict[str, Any]:
    init_db()
    where_sql, params = _build_session_where(search, tier)

    with _connect() as conn:
        total_row = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM sessions {where_sql}",
            tuple(params),
        ).fetchone()
        total = int(total_row["cnt"]) if total_row else 0

        rows = conn.execute(
            f"""
            SELECT session_id, caller_label, turn, risk_score, peak_risk,
                   defense_tier, pii_protected_total, bait_mode_active,
                   bait_ever_activated, ioc_list_json, verdict, created_at, updated_at
            FROM sessions
            {where_sql}
            ORDER BY updated_at DESC
            LIMIT ? OFFSET ?
            """,
            tuple(params + [limit, offset]),
        ).fetchall()

    results: List[Dict[str, Any]] = []
    for row in rows:
        iocs = json.loads(row["ioc_list_json"] or "[]")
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
                "bait_ever_activated": bool(row["bait_ever_activated"]),
                "verdict": row["verdict"],
                "ioc_count": len(iocs),
                "extracted_iocs": iocs,
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
            }
        )
    return {
        "sessions": results,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def list_sessions(
    limit: int = 50,
    offset: int = 0,
    search: str = "",
    tier: str = "",
) -> List[Dict[str, Any]]:
    return list_sessions_paginated(
        limit=limit, offset=offset, search=search, tier=tier
    )["sessions"]


def delete_session(session_id: str) -> bool:
    init_db()
    with _connect() as conn:
        cur = conn.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))
        conn.commit()
        return cur.rowcount > 0


def get_dashboard_stats() -> Dict[str, Any]:
    init_db()
    with _connect() as conn:
        agg = conn.execute(
            """
            SELECT
                COUNT(*) AS total_sessions,
                COALESCE(SUM(CASE WHEN peak_risk >= 60 THEN 1 ELSE 0 END), 0) AS scams_blocked,
                COALESCE(SUM(CASE WHEN risk_score < 30 AND peak_risk < 60 THEN 1 ELSE 0 END), 0) AS genuine_cleared,
                COALESCE(SUM(CASE WHEN bait_mode_active = 1 THEN 1 ELSE 0 END), 0) AS active_bait_sessions,
                COALESCE(SUM(CASE WHEN bait_ever_activated = 1 THEN 1 ELSE 0 END), 0) AS bait_activations,
                COALESCE(SUM(pii_protected_total), 0) AS pii_protected_total,
                COALESCE(ROUND(AVG(peak_risk)), 0) AS avg_peak_risk
            FROM sessions
            WHERE turn > 0
            """
        ).fetchone()

        ioc_rows = conn.execute(
            "SELECT ioc_list_json FROM sessions WHERE turn > 0"
        ).fetchall()

        recent_rows = conn.execute(
            """
            SELECT session_id, caller_label, turn, risk_score, peak_risk,
                   defense_tier, pii_protected_total, bait_mode_active,
                   bait_ever_activated, ioc_list_json, verdict, created_at, updated_at
            FROM sessions
            WHERE turn > 0
            ORDER BY updated_at DESC
            LIMIT 6
            """
        ).fetchall()

    all_iocs: set[str] = set()
    for r in ioc_rows:
        for ioc in json.loads(r["ioc_list_json"] or "[]"):
            all_iocs.add(ioc)

    recent_sessions: List[Dict[str, Any]] = []
    for row in recent_rows:
        iocs = json.loads(row["ioc_list_json"] or "[]")
        recent_sessions.append(
            {
                "session_id": row["session_id"],
                "caller_label": row["caller_label"],
                "turn": row["turn"],
                "risk_score": row["risk_score"],
                "peak_risk": row["peak_risk"],
                "defense_tier": row["defense_tier"],
                "pii_protected_total": row["pii_protected_total"],
                "bait_mode_active": bool(row["bait_mode_active"]),
                "bait_ever_activated": bool(row["bait_ever_activated"]),
                "verdict": row["verdict"],
                "ioc_count": len(iocs),
                "extracted_iocs": iocs,
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
            }
        )

    return {
        "scope": "lifetime",
        "total_sessions": int(agg["total_sessions"]),
        "scams_blocked": int(agg["scams_blocked"]),
        "genuine_cleared": int(agg["genuine_cleared"]),
        "active_bait_sessions": int(agg["active_bait_sessions"]),
        "bait_activations": int(agg["bait_activations"]),
        "pii_protected_total": int(agg["pii_protected_total"]),
        "unique_iocs_count": len(all_iocs),
        "avg_peak_risk": int(agg["avg_peak_risk"]),
        "recent_sessions": recent_sessions,
    }


def get_all_intel() -> Dict[str, Any]:
    init_db()
    ioc_records: List[Dict[str, Any]] = []
    web_intel_records: List[Dict[str, Any]] = []

    with _connect() as conn:
        cur = conn.execute(
            """
            SELECT session_id, caller_label, defense_tier, risk_score, peak_risk,
                   state_json, updated_at
            FROM sessions
            WHERE turn > 0
            ORDER BY updated_at DESC
            """
        )
        while True:
            batch = cur.fetchmany(100)
            if not batch:
                break
            for row in batch:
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

    raw_rules = payload.get("custom_rules", current["custom_rules"])
    if isinstance(raw_rules, list):
        clean_rules: List[str] = []
        seen: set[str] = set()
        for r in raw_rules:
            if not isinstance(r, str):
                continue
            cleaned = r.strip()[:120]
            if cleaned and cleaned.lower() not in seen:
                seen.add(cleaned.lower())
                clean_rules.append(cleaned)
            if len(clean_rules) >= 20:
                break
        custom_rules = clean_rules
    else:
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
