import os
import sqlite3
import time
from datetime import datetime, timezone
from typing import Any, Optional

def get_db_path() -> str:

    return os.getenv("DB_PATH", "/data/alarm.db")

def utc_now_iso() -> str:

    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def get_connection(db_path: Optional[str] = None) -> sqlite3.Connection:

    path = db_path or get_db_path()
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    conn = sqlite3.connect(path, timeout=5.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn

def init_db(db_path: Optional[str] = None) -> None:

    conn = get_connection(db_path)
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id TEXT UNIQUE NOT NULL,
                device_id TEXT NOT NULL,
                device_ts INTEGER NOT NULL DEFAULT 0,
                server_ts TEXT NOT NULL,
                type TEXT NOT NULL,
                zone TEXT,
                state TEXT NOT NULL,
                actor TEXT,
                details TEXT,
                buffered INTEGER NOT NULL DEFAULT 0
            );

            CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
            CREATE INDEX IF NOT EXISTS idx_events_server_ts ON events(server_ts);

            CREATE TABLE IF NOT EXISTS device_status (
                device_id TEXT PRIMARY KEY,
                state TEXT NOT NULL DEFAULT 'DISARMED',
                fault_net INTEGER NOT NULL DEFAULT 0,
                fault_tamper INTEGER NOT NULL DEFAULT 0,
                zone_door INTEGER NOT NULL DEFAULT 0,
                zone_window INTEGER NOT NULL DEFAULT 0,
                zone_pir INTEGER NOT NULL DEFAULT 0,
                zone_panic INTEGER NOT NULL DEFAULT 0,
                buffer_size INTEGER NOT NULL DEFAULT 0,
                online INTEGER NOT NULL DEFAULT 0,
                last_heartbeat_ts REAL NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.commit()
    finally:
        conn.close()

def insert_events(events: list[dict[str, Any]], db_path: Optional[str] = None) -> tuple[int, int]:

    conn = get_connection(db_path)
    accepted = 0
    duplicates = 0
    now_iso = utc_now_iso()
    try:
        cur = conn.cursor()
        for ev in events:
            cur.execute(
                """
                INSERT OR IGNORE INTO events (
                    event_id, device_id, device_ts, server_ts,
                    type, zone, state, actor, details, buffered
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ev["event_id"],
                    ev.get("device_id", "esp32-alarm-01"),
                    int(ev.get("device_ts", 0)),
                    now_iso,
                    ev["type"],
                    ev.get("zone"),
                    ev["state"],
                    ev.get("actor"),
                    ev.get("details"),
                    1 if ev.get("buffered", False) else 0,
                ),
            )
            if cur.rowcount == 1:
                accepted += 1
            else:
                duplicates += 1
        conn.commit()
    finally:
        conn.close()
    return accepted, duplicates

def upsert_heartbeat(payload: dict[str, Any], db_path: Optional[str] = None) -> str:

    conn = get_connection(db_path)
    now_ts = time.time()
    updated_at = utc_now_iso()
    zones = payload.get("zones") or {}
    try:
        conn.execute(
            """
            INSERT INTO device_status (
                device_id, state, fault_net, fault_tamper,
                zone_door, zone_window, zone_pir, zone_panic,
                buffer_size, online, last_heartbeat_ts, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            ON CONFLICT(device_id) DO UPDATE SET
                state = excluded.state,
                fault_net = excluded.fault_net,
                fault_tamper = excluded.fault_tamper,
                zone_door = excluded.zone_door,
                zone_window = excluded.zone_window,
                zone_pir = excluded.zone_pir,
                zone_panic = excluded.zone_panic,
                buffer_size = excluded.buffer_size,
                online = 1,
                last_heartbeat_ts = excluded.last_heartbeat_ts,
                updated_at = excluded.updated_at
            """,
            (
                payload["device_id"],
                payload["state"],
                1 if payload.get("fault_net", False) else 0,
                1 if payload.get("fault_tamper", False) else 0,
                1 if zones.get("door", False) else 0,
                1 if zones.get("window", False) else 0,
                1 if zones.get("pir", False) else 0,
                1 if zones.get("panic", False) else 0,
                int(payload.get("buffer_size", 0)),
                now_ts,
                updated_at,
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return updated_at

def get_latest_device_status(db_path: Optional[str] = None) -> dict[str, Any]:

    conn = get_connection(db_path)
    try:
        row = conn.execute(
            "SELECT * FROM device_status ORDER BY last_heartbeat_ts DESC LIMIT 1"
        ).fetchone()
    finally:
        conn.close()

    if row is None:
        return {
            "device_id": None,
            "online": False,
            "state": "UNKNOWN",
            "faults": {"net": False, "tamper": False},
            "zones": {"door": False, "window": False, "pir": False, "panic": False},
            "buffer_size": 0,
            "last_heartbeat_ts": 0,
            "updated_at": None,
        }

    return {
        "device_id": row["device_id"],
        "online": bool(row["online"]),
        "state": row["state"],
        "faults": {
            "net": bool(row["fault_net"]),
            "tamper": bool(row["fault_tamper"]),
        },
        "zones": {
            "door": bool(row["zone_door"]),
            "window": bool(row["zone_window"]),
            "pir": bool(row["zone_pir"]),
            "panic": bool(row["zone_panic"]),
        },
        "buffer_size": row["buffer_size"],
        "last_heartbeat_ts": row["last_heartbeat_ts"],
        "updated_at": row["updated_at"],
    }

def _row_to_event_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "event_id": row["event_id"],
        "device_id": row["device_id"],
        "device_ts": row["device_ts"],
        "server_ts": row["server_ts"],
        "type": row["type"],
        "zone": row["zone"],
        "state": row["state"],
        "actor": row["actor"],
        "details": row["details"],
        "buffered": bool(row["buffered"]),
    }

def query_events(
    event_type: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
    db_path: Optional[str] = None,
) -> tuple[list[dict[str, Any]], int]:

    conn = get_connection(db_path)
    use_filter = bool(event_type and event_type != "ALL")
    try:
        if use_filter:
            total = conn.execute(
                "SELECT COUNT(*) FROM events WHERE type = ?", (event_type,)
            ).fetchone()[0]
            rows = conn.execute(
                "SELECT * FROM events WHERE type = ? ORDER BY id DESC LIMIT ? OFFSET ?",
                (event_type, limit, offset),
            ).fetchall()
        else:
            total = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
            rows = conn.execute(
                "SELECT * FROM events ORDER BY id DESC LIMIT ? OFFSET ?",
                (limit, offset),
            ).fetchall()
    finally:
        conn.close()

    return [_row_to_event_dict(r) for r in rows], total

def export_events_rows(
    event_type: Optional[str] = None, db_path: Optional[str] = None
) -> list[dict[str, Any]]:

    conn = get_connection(db_path)
    use_filter = bool(event_type and event_type != "ALL")
    try:
        if use_filter:
            rows = conn.execute(
                "SELECT * FROM events WHERE type = ? ORDER BY id DESC", (event_type,)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM events ORDER BY id DESC").fetchall()
    finally:
        conn.close()
    return [_row_to_event_dict(r) for r in rows]

def check_stale_devices(timeout_sec: float, db_path: Optional[str] = None) -> int:

    conn = get_connection(db_path)
    marked_offline = 0
    now = time.time()
    now_iso = utc_now_iso()
    try:
        rows = conn.execute(
            "SELECT device_id, state, last_heartbeat_ts FROM device_status WHERE online = 1"
        ).fetchall()
        for row in rows:
            if now - row["last_heartbeat_ts"] > timeout_sec:
                device_id = row["device_id"]
                conn.execute(
                    "UPDATE device_status SET online = 0, updated_at = ? WHERE device_id = ?",
                    (now_iso, device_id),
                )
                event_id = f"server_connlost_{device_id}_{int(now)}"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO events (
                        event_id, device_id, device_ts, server_ts,
                        type, zone, state, actor, details, buffered
                    ) VALUES (?, ?, 0, ?, 'CONNECTION_LOST', NULL, ?, 'server', 'Heartbeat timeout exceeded', 0)
                    """,
                    (event_id, device_id, now_iso, row["state"]),
                )
                marked_offline += 1
        if marked_offline:
            conn.commit()
    finally:
        conn.close()
    return marked_offline
