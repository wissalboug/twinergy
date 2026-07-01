"""SQLite persistence layer — tables, CRUD, and initial data seeding."""
import sqlite3
import json
import os
from datetime import datetime, date
from typing import Optional

from config import DATABASE_PATH, DATASET_PATH, ENERGY_FEATURES, J_TO_KWH


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DATABASE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db() -> None:
    """Create tables if they do not exist."""
    with _get_conn() as conn:
        conn.executescript("""
        CREATE TABLE IF NOT EXISTS sensor_readings (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp     DATETIME NOT NULL,
            date          TEXT NOT NULL,
            hour          INTEGER NOT NULL,
            features_json TEXT NOT NULL,
            energy_actual_j REAL
        );
        CREATE INDEX IF NOT EXISTS idx_sr_date ON sensor_readings(date);
        CREATE INDEX IF NOT EXISTS idx_sr_ts   ON sensor_readings(timestamp);

        CREATE TABLE IF NOT EXISTS predictions (
            id                   INTEGER PRIMARY KEY AUTOINCREMENT,
            date                 TEXT NOT NULL,
            hour                 INTEGER NOT NULL,
            energy_predicted_j   REAL NOT NULL,
            energy_predicted_kwh REAL NOT NULL,
            solar_predicted_w    REAL NOT NULL,
            solar_predicted_kwh  REAL NOT NULL,
            features_json        TEXT NOT NULL,
            created_at           DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_pred_date ON predictions(date);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_pred_uniq ON predictions(date, hour);

        CREATE TABLE IF NOT EXISTS optimization_results (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            date        TEXT NOT NULL UNIQUE,
            result_json TEXT NOT NULL,
            created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS alerts (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            type       TEXT NOT NULL,
            message    TEXT NOT NULL,
            resolved   INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS users (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            username        TEXT NOT NULL UNIQUE,
            hashed_password TEXT NOT NULL,
            created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        """)
        # Deduplicate any existing alerts (keep latest per type+message+day),
        # then enforce uniqueness at the DB level so INSERT OR IGNORE works.
        conn.execute("""
            DELETE FROM alerts WHERE id NOT IN (
                SELECT MAX(id) FROM alerts GROUP BY type, message, date(created_at)
            )
        """)
        conn.execute("""
            CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_dedup
            ON alerts(type, message, date(created_at))
        """)


# ── Sensor readings ────────────────────────────────────────────────────────────

def insert_reading(timestamp: datetime, features: dict, energy_actual_j: Optional[float] = None) -> None:
    d = timestamp.strftime("%Y-%m-%d")
    h = timestamp.hour
    with _get_conn() as conn:
        conn.execute(
            "INSERT INTO sensor_readings (timestamp, date, hour, features_json, energy_actual_j) VALUES (?,?,?,?,?)",
            (timestamp.isoformat(), d, h, json.dumps(features), energy_actual_j),
        )


def get_last_n_readings(n: int) -> list[dict]:
    """Return the n most recent sensor_readings as list of dicts (oldest first)."""
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM sensor_readings ORDER BY timestamp DESC LIMIT ?", (n,)
        ).fetchall()
    result = [dict(r) for r in reversed(rows)]
    for r in result:
        r["features"] = json.loads(r["features_json"])
    return result


def count_readings() -> int:
    with _get_conn() as conn:
        return conn.execute("SELECT COUNT(*) FROM sensor_readings").fetchone()[0]


def get_last_reading_timestamp() -> Optional[str]:
    """Return ISO timestamp of the most recent sensor reading, or None."""
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT timestamp FROM sensor_readings ORDER BY timestamp DESC LIMIT 1"
        ).fetchone()
    return row["timestamp"] if row else None


def get_hourly_actuals_for_date(date_str: str) -> dict[int, float]:
    """Return average actual energy (kWh) per hour from sensor_readings for a date."""
    with _get_conn() as conn:
        rows = conn.execute(
            """SELECT hour, AVG(energy_actual_j) AS avg_j
               FROM sensor_readings
               WHERE date = ? AND energy_actual_j IS NOT NULL
               GROUP BY hour""",
            (date_str,),
        ).fetchall()
    return {r["hour"]: round(r["avg_j"] * J_TO_KWH, 4) for r in rows}


def get_last_reading_for_hour(date_str: str, hour: int) -> Optional[float]:
    """Return the most recent actual energy (kWh) from sensor_readings for a date/hour."""
    with _get_conn() as conn:
        row = conn.execute(
            """SELECT energy_actual_j FROM sensor_readings
               WHERE date(timestamp) = ? AND strftime('%H', timestamp) = ?
               AND energy_actual_j IS NOT NULL
               ORDER BY timestamp DESC LIMIT 1""",
            (date_str, f"{hour:02d}"),
        ).fetchone()
    return round(row["energy_actual_j"] * J_TO_KWH, 4) if row else None


# ── Predictions ────────────────────────────────────────────────────────────────

def upsert_prediction(
    date_str: str,
    hour: int,
    energy_j: float,
    solar_w: float,
    features: dict,
) -> None:
    kwh = energy_j * J_TO_KWH
    solar_kwh = solar_w / 1000.0  # W for 1 h → kWh
    with _get_conn() as conn:
        conn.execute(
            """INSERT INTO predictions
               (date, hour, energy_predicted_j, energy_predicted_kwh,
                solar_predicted_w, solar_predicted_kwh, features_json)
               VALUES (?,?,?,?,?,?,?)
               ON CONFLICT(date, hour) DO UPDATE SET
                   energy_predicted_j   = excluded.energy_predicted_j,
                   energy_predicted_kwh = excluded.energy_predicted_kwh,
                   solar_predicted_w    = excluded.solar_predicted_w,
                   solar_predicted_kwh  = excluded.solar_predicted_kwh,
                   features_json        = excluded.features_json,
                   created_at           = CURRENT_TIMESTAMP""",
            (date_str, hour, energy_j, kwh, solar_w, solar_kwh, json.dumps(features)),
        )


def get_prediction_for_hour(date_str: str, hour: int) -> Optional[float]:
    """Return energy_predicted_j for a specific date and hour, or None if missing."""
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT energy_predicted_j FROM predictions WHERE date=? AND hour=?",
            (date_str, hour),
        ).fetchone()
    return float(row["energy_predicted_j"]) if row else None


def get_predictions_for_date(date_str: str) -> list[dict]:
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM predictions WHERE date=? ORDER BY hour", (date_str,)
        ).fetchall()
    result = [dict(r) for r in rows]
    for r in result:
        r["features"] = json.loads(r["features_json"])
    return result


def get_forecast_consumed_kwh(date_str: str, max_hour_exclusive: int) -> float:
    """Sum energy_predicted_kwh for a specific date and hours strictly before max_hour."""
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT COALESCE(SUM(energy_predicted_kwh), 0.0) FROM predictions WHERE date=? AND hour<?",
            (date_str, max_hour_exclusive),
        ).fetchone()
    return float(row[0])


def delete_predictions_for_date(date_str: str) -> None:
    """Delete all predictions for a date so they can be regenerated cleanly."""
    with _get_conn() as conn:
        conn.execute("DELETE FROM predictions WHERE date=?", (date_str,))


def get_predictions_range(start: str, end: str) -> list[dict]:
    """Return all predictions between start and end dates (inclusive)."""
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM predictions WHERE date>=? AND date<=? ORDER BY date, hour",
            (start, end),
        ).fetchall()
    result = [dict(r) for r in rows]
    for r in result:
        r["features"] = json.loads(r["features_json"])
    return result


def get_energy_at_offset(date_str: str, hour: int, offset_hours: int) -> float:
    """Return predicted energy_j `offset_hours` before the given date/hour."""
    from datetime import datetime, timedelta
    dt = datetime.strptime(f"{date_str} {hour:02d}:00", "%Y-%m-%d %H:%M")
    target = dt - timedelta(hours=offset_hours)
    t_date = target.strftime("%Y-%m-%d")
    t_hour = target.hour
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT energy_predicted_j FROM predictions WHERE date=? AND hour=?",
            (t_date, t_hour),
        ).fetchone()
    return float(row[0]) if row else 0.0


# ── Optimization results ───────────────────────────────────────────────────────

def upsert_optimization(date_str: str, result: dict) -> None:
    with _get_conn() as conn:
        conn.execute(
            """INSERT INTO optimization_results (date, result_json) VALUES (?,?)
               ON CONFLICT(date) DO UPDATE SET result_json=excluded.result_json,
               created_at=CURRENT_TIMESTAMP""",
            (date_str, json.dumps(result)),
        )


def get_optimization_for_date(date_str: str) -> Optional[dict]:
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT result_json FROM optimization_results WHERE date=?", (date_str,)
        ).fetchone()
    return json.loads(row[0]) if row else None


# ── Alerts ─────────────────────────────────────────────────────────────────────

def alert_exists_recent(alert_type: str, message: str, minutes: int = 30) -> bool:
    """Return True if an identical alert (same type+message) was inserted within the last `minutes`."""
    with _get_conn() as conn:
        row = conn.execute(
            """SELECT 1 FROM alerts
               WHERE type = ? AND message = ?
               AND created_at >= datetime('now', ? || ' minutes')
               LIMIT 1""",
            (alert_type, message, f"-{minutes}"),
        ).fetchone()
    return row is not None


def insert_alert(alert_type: str, message: str) -> int:
    with _get_conn() as conn:
        cur = conn.execute(
            "INSERT OR IGNORE INTO alerts (type, message) VALUES (?,?)", (alert_type, message)
        )
        return cur.lastrowid or 0


def get_active_alerts() -> list[dict]:
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM alerts WHERE resolved=0 ORDER BY created_at DESC"
        ).fetchall()
    return [dict(r) for r in rows]


def resolve_alert(alert_id: int) -> bool:
    with _get_conn() as conn:
        cur = conn.execute(
            "UPDATE alerts SET resolved=1 WHERE id=?", (alert_id,)
        )
        return cur.rowcount > 0


def clear_old_alerts() -> None:
    with _get_conn() as conn:
        conn.execute(
            "DELETE FROM alerts WHERE resolved=1 AND created_at < datetime('now','-7 days')"
        )


# ── History helper ─────────────────────────────────────────────────────────────

def get_history_days(n_days: int = 14) -> list[dict]:
    """Return per-date aggregates for the last n_days with at least 1 prediction."""
    with _get_conn() as conn:
        rows = conn.execute(
            """SELECT date,
                      GROUP_CONCAT(energy_predicted_kwh ORDER BY hour) AS kwh_list,
                      GROUP_CONCAT(solar_predicted_kwh  ORDER BY hour) AS solar_list,
                      SUM(energy_predicted_kwh)                        AS total_kwh
               FROM predictions
               GROUP BY date
               ORDER BY date DESC
               LIMIT ?""",
            (n_days,),
        ).fetchall()
    days = []
    for row in reversed(rows):
        kwh_vals = [float(x) for x in row["kwh_list"].split(",")]
        days.append({
            "date":                row["date"],
            "load_predicted":      kwh_vals,
            "total_predicted_kwh": round(row["total_kwh"], 3),
            "solar_predicted":     [float(x) for x in row["solar_list"].split(",")],
        })
    return days


# ── Users ─────────────────────────────────────────────────────────────────────

def get_user_by_username(username: str) -> Optional[dict]:
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT id, username, hashed_password, created_at FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    return dict(row) if row else None


def create_user(username: str, hashed_password: str) -> int:
    with _get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO users (username, hashed_password) VALUES (?, ?)",
            (username, hashed_password),
        )
        return cur.lastrowid


def delete_user(username: str) -> bool:
    with _get_conn() as conn:
        cur = conn.execute("DELETE FROM users WHERE username = ?", (username,))
        return cur.rowcount > 0


# ── Initial data seed ──────────────────────────────────────────────────────────

def seed_initial_data() -> None:
    """
    Populate sensor_readings with the last LOOKBACK rows from the dataset that
    have non-zero energy, so the first prediction has a full context window.
    """
    if count_readings() >= 24:
        return  # already seeded

    import pandas as pd
    from config import LOOKBACK

    df = pd.read_csv(DATASET_PATH, parse_dates=["Timestamp"])
    df = df.sort_values("Timestamp").reset_index(drop=True)

    # Prefer rows where building actually consumed energy
    non_zero = df[df["Total Building Energy [J]"] > 0]
    seed_df = non_zero.tail(LOOKBACK) if len(non_zero) >= LOOKBACK else df.tail(LOOKBACK)

    with _get_conn() as conn:
        for _, row in seed_df.iterrows():
            ts = row["Timestamp"]
            features = {f: float(row[f]) for f in ENERGY_FEATURES if f in row.index}
            energy_j = float(row["Total Building Energy [J]"])
            conn.execute(
                "INSERT OR IGNORE INTO sensor_readings "
                "(timestamp, date, hour, features_json, energy_actual_j) VALUES (?,?,?,?,?)",
                (ts.isoformat(), ts.strftime("%Y-%m-%d"), int(row["hour"]),
                 json.dumps(features), energy_j),
            )

    # Also seed predictions table from same rows so lag lookups work on day 1
    with _get_conn() as conn:
        for _, row in seed_df.iterrows():
            ts = row["Timestamp"]
            d = ts.strftime("%Y-%m-%d")
            h = int(row["hour"])
            energy_j = float(row["Total Building Energy [J]"])
            # Solar not in dataset → seed as 0
            conn.execute(
                """INSERT OR IGNORE INTO predictions
                   (date, hour, energy_predicted_j, energy_predicted_kwh,
                    solar_predicted_w, solar_predicted_kwh, features_json)
                   VALUES (?,?,?,?,?,?,?)""",
                (d, h, energy_j, energy_j * J_TO_KWH, 0.0, 0.0,
                 json.dumps({f: float(row[f]) for f in ENERGY_FEATURES if f in row.index})),
            )
