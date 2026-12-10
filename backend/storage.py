import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path


def database_path():
    return Path(os.environ.get("IELTS_DB", Path(__file__).resolve().parent.parent / "data" / "lab.sqlite3"))


@contextmanager
def connection():
    db = database_path()
    db.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db, timeout=15)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def initialize():
    with connection() as db:
        db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS vocabulary (
                id INTEGER PRIMARY KEY,
                word TEXT NOT NULL UNIQUE,
                context TEXT NOT NULL,
                meaning TEXT NOT NULL,
                step INTEGER NOT NULL DEFAULT 0,
                due TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS draft (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                payload TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS model_usage (
                id INTEGER PRIMARY KEY,
                happened_at TEXT NOT NULL,
                host TEXT NOT NULL,
                model TEXT NOT NULL,
                prompt_tokens INTEGER,
                completion_tokens INTEGER,
                characters INTEGER NOT NULL DEFAULT 0,
                cost_usd REAL
            );
            CREATE INDEX IF NOT EXISTS model_usage_date ON model_usage(happened_at);
            CREATE TABLE IF NOT EXISTS materials (
                id INTEGER PRIMARY KEY,
                identity TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                card TEXT NOT NULL,
                filing TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY,
                kind TEXT NOT NULL,
                demo INTEGER NOT NULL,
                question TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                payload TEXT NOT NULL
            );
        """)


def load_draft():
    with connection() as db:
        row = db.execute("SELECT payload FROM draft WHERE id=1").fetchone()
    return json.loads(row["payload"]) if row else None


def save_draft(draft):
    with connection() as db:
        db.execute("INSERT INTO draft VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
                   (draft.model_dump_json(),))


def record(kind, demo, source, report):
    result = {"source": source, "report": report.model_dump()}
    with connection() as db:
        cursor = db.execute("INSERT INTO history(kind,demo,question,payload) VALUES(?,?,?,?)",
                            (kind, int(demo), source["question"], json.dumps(result, ensure_ascii=False)))
        row = db.execute("SELECT id,kind,demo,question,created_at FROM history WHERE id=?", (cursor.lastrowid,)).fetchone()
    return dict(row) | result


def history():
    with connection() as db:
        return [dict(row) for row in db.execute(
            "SELECT id,kind,demo,question,created_at FROM history ORDER BY id DESC")]


def real_grade_snapshots():
    with connection() as db:
        for row in db.execute("SELECT id,created_at,payload FROM history WHERE kind='grade' AND demo=0 ORDER BY id DESC"):
            yield {"id": row["id"], "created_at": row["created_at"]} | json.loads(row["payload"])


def material_row(row):
    return {"id": row["id"], "created_at": row["created_at"], "card": json.loads(row["card"]), "filing": json.loads(row["filing"])}


def save_material(identity, card, filing):
    with connection() as db:
        db.execute("INSERT INTO materials(identity,card,filing) VALUES (?,?,?) ON CONFLICT(identity) DO NOTHING",
                   (identity, card, filing))
        return material_row(db.execute("SELECT * FROM materials WHERE identity=?", (identity,)).fetchone())


def list_materials():
    with connection() as db:
        return [material_row(row) for row in db.execute("SELECT * FROM materials ORDER BY id DESC")]


def file_material(material_id, filing):
    with connection() as db:
        row = db.execute("UPDATE materials SET filing=? WHERE id=? RETURNING *", (filing, material_id)).fetchone()
        return material_row(row) if row else None


def read_record(record_id):
    with connection() as db:
        row = db.execute("SELECT * FROM history WHERE id=?", (record_id,)).fetchone()
    if not row:
        return None
    fields = dict(row)
    return fields | json.loads(fields.pop("payload"))
