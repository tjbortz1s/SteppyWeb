from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

INDEX_DB_NAME = "generation_index.sqlite3"
INDEX_BACKUP_DIR_NAME = "generation_index_backups"
INDEX_BACKUP_INTERVAL_SECONDS = 15 * 60
INDEX_BACKUP_RETENTION_COUNT = 48


def index_db_path(artifacts_dir: Path) -> Path:
    return artifacts_dir / INDEX_DB_NAME


def index_backup_dir(artifacts_dir: Path) -> Path:
    return artifacts_dir / INDEX_BACKUP_DIR_NAME


def _open_index_db(artifacts_dir: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(str(index_db_path(artifacts_dir)))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=FULL;")
    conn.execute("PRAGMA wal_autocheckpoint=1000;")
    conn.execute("PRAGMA temp_store=MEMORY;")
    return conn


def _metadata_relative_path(saved_audio_dir: Path, metadata_path: Path) -> str:
    return metadata_path.relative_to(saved_audio_dir).as_posix()


def _metadata_url_from_relative_path(relpath: str) -> str:
    return f"/saved-audio/{relpath}"


def _build_search_text(payload: dict[str, Any]) -> str:
    fields = [
        str(payload.get("run_id") or ""),
        str(payload.get("project_name") or ""),
        str(payload.get("project_generation_index") or ""),
        str(payload.get("created_at") or ""),
    ]
    for file_item in payload.get("files") or []:
        fields.append(str(file_item.get("filename") or ""))
    return " ".join(fields).lower()


def _ensure_generation_index_schema(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS generation_runs (
            run_id TEXT PRIMARY KEY,
            created_at TEXT,
            created_epoch REAL NOT NULL,
            project_name TEXT,
            project_generation_index INTEGER,
            metadata_relpath TEXT UNIQUE NOT NULL,
            search_text TEXT NOT NULL,
            metadata_json TEXT NOT NULL
        )
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_generation_created_epoch ON generation_runs(created_epoch DESC)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_generation_project_name ON generation_runs(project_name)")
    conn.commit()


def _index_generation_payload(
    conn: sqlite3.Connection,
    saved_audio_dir: Path,
    payload: dict[str, Any],
    metadata_path: Path,
) -> None:
    relpath = _metadata_relative_path(saved_audio_dir, metadata_path)
    payload_copy = dict(payload)
    payload_copy["metadata_url"] = _metadata_url_from_relative_path(relpath)
    search_text = _build_search_text(payload_copy)
    created_at = str(payload_copy.get("created_at") or "")
    created_epoch = float(metadata_path.stat().st_mtime)
    project_name = payload_copy.get("project_name")
    project_name_value = str(project_name).strip() if project_name is not None else None
    if project_name_value == "":
        project_name_value = None
    project_generation_index = payload_copy.get("project_generation_index")
    if isinstance(project_generation_index, str) and project_generation_index.isdigit():
        project_generation_index = int(project_generation_index)
    if not isinstance(project_generation_index, int):
        project_generation_index = None
    conn.execute(
        """
        INSERT INTO generation_runs (
            run_id, created_at, created_epoch, project_name,
            project_generation_index, metadata_relpath, search_text, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(run_id) DO UPDATE SET
            created_at=excluded.created_at,
            created_epoch=excluded.created_epoch,
            project_name=excluded.project_name,
            project_generation_index=excluded.project_generation_index,
            metadata_relpath=excluded.metadata_relpath,
            search_text=excluded.search_text,
            metadata_json=excluded.metadata_json
        """,
        (
            str(payload_copy.get("run_id") or metadata_path.parent.name),
            created_at,
            created_epoch,
            project_name_value,
            project_generation_index,
            relpath,
            search_text,
            json.dumps(payload_copy),
        ),
    )


def _backfill_generation_index(conn: sqlite3.Connection, saved_audio_dir: Path) -> None:
    existing_count = conn.execute("SELECT COUNT(*) AS c FROM generation_runs").fetchone()
    if existing_count and int(existing_count["c"]) > 0:
        return
    for metadata_path in saved_audio_dir.rglob("metadata.json"):
        try:
            payload = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        payload["run_id"] = payload.get("run_id") or metadata_path.parent.name
        _index_generation_payload(conn, saved_audio_dir, payload, metadata_path)
    conn.commit()


def create_index_backup(artifacts_dir: Path, force: bool = False) -> None:
    db_path = index_db_path(artifacts_dir)
    if not db_path.exists():
        return

    backup_dir = index_backup_dir(artifacts_dir)
    backup_dir.mkdir(parents=True, exist_ok=True)
    existing = sorted(backup_dir.glob("generation_index_*.sqlite3"), key=lambda p: p.name)

    if not force and existing:
        latest = existing[-1]
        age_seconds = datetime.now(timezone.utc).timestamp() - latest.stat().st_mtime
        if age_seconds < INDEX_BACKUP_INTERVAL_SECONDS:
            return

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_path = backup_dir / f"generation_index_{timestamp}.sqlite3"
    with sqlite3.connect(str(db_path)) as src, sqlite3.connect(str(backup_path)) as dst:
        src.execute("PRAGMA wal_checkpoint(PASSIVE);")
        src.backup(dst)
        dst.commit()

    all_backups = sorted(backup_dir.glob("generation_index_*.sqlite3"), key=lambda p: p.name)
    excess = len(all_backups) - INDEX_BACKUP_RETENTION_COUNT
    if excess > 0:
        for old_backup in all_backups[:excess]:
            try:
                old_backup.unlink()
            except OSError:
                continue


def init_generation_index(artifacts_dir: Path, saved_audio_dir: Path) -> None:
    with _open_index_db(artifacts_dir) as conn:
        _ensure_generation_index_schema(conn)
        _backfill_generation_index(conn, saved_audio_dir)
    create_index_backup(artifacts_dir, force=True)


def index_generation_run(
    artifacts_dir: Path,
    saved_audio_dir: Path,
    payload: dict[str, Any],
    metadata_path: Path,
) -> None:
    with _open_index_db(artifacts_dir) as conn:
        _index_generation_payload(conn, saved_audio_dir, payload, metadata_path)
        conn.commit()
    create_index_backup(artifacts_dir, force=False)


def next_project_generation_index(artifacts_dir: Path, project_name: str | None) -> int | None:
    if not project_name:
        return None
    target = project_name.strip()
    if not target:
        return None
    with _open_index_db(artifacts_dir) as conn:
        row = conn.execute(
            """
            SELECT COALESCE(MAX(project_generation_index), 0) AS max_index
            FROM generation_runs
            WHERE project_name = ?
            """,
            (target,),
        ).fetchone()
    max_index = int(row["max_index"]) if row and row["max_index"] is not None else 0
    return max_index + 1


def query_generation_history(
    artifacts_dir: Path,
    search: str,
    limit: int,
) -> tuple[list[dict[str, Any]], int]:
    search_term = search.strip().lower()
    items: list[dict[str, Any]] = []

    with _open_index_db(artifacts_dir) as conn:
        if search_term:
            total_matches_row = conn.execute(
                "SELECT COUNT(*) AS count FROM generation_runs WHERE instr(search_text, ?) > 0",
                (search_term,),
            ).fetchone()
            rows = conn.execute(
                """
                SELECT metadata_json
                FROM generation_runs
                WHERE instr(search_text, ?) > 0
                ORDER BY created_epoch DESC
                LIMIT ?
                """,
                (search_term, limit),
            ).fetchall()
        else:
            total_matches_row = conn.execute("SELECT COUNT(*) AS count FROM generation_runs").fetchone()
            rows = conn.execute(
                """
                SELECT metadata_json
                FROM generation_runs
                ORDER BY created_epoch DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

    for row in rows:
        try:
            payload = json.loads(row["metadata_json"])
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(payload, dict):
            items.append(payload)

    total_matches = int(total_matches_row["count"]) if total_matches_row else 0
    return items, total_matches
