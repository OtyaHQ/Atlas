#!/usr/bin/env python3
"""Rehearse a trusted SQLite SQL export in memory; never connect to production."""
import argparse
import hashlib
import hmac
import json
import re
import sqlite3
import sys
import time
from pathlib import Path

MAX_BYTES = 64 * 1024 * 1024
TIMEOUT_SECONDS = 60
ALLOWED_PRAGMAS = {"foreign_keys", "defer_foreign_keys"}
DENIED_ACTIONS = {
    sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH,
    sqlite3.SQLITE_CREATE_VTABLE, sqlite3.SQLITE_DROP_VTABLE,
}


class RestoreError(Exception):
    """An intentionally sanitized restore validation error."""


def verify_restore(path, expected_sha256, expected_tables):
    if not re.fullmatch(r"[a-fA-F0-9]{64}", expected_sha256):
        raise RestoreError("Expected SHA-256 must be a 64-character hexadecimal digest.")
    if not expected_tables or any(not t or "\x00" in t for t in expected_tables):
        raise RestoreError("At least one valid expected table is required.")
    try:
        with open(path, "rb") as stream:
            data = stream.read(MAX_BYTES + 1)
    except OSError:
        raise RestoreError("Backup could not be read.") from None
    if not data or len(data) > MAX_BYTES:
        raise RestoreError("Backup is empty or exceeds the rehearsal size limit.")
    if not hmac.compare_digest(hashlib.sha256(data).hexdigest(), expected_sha256.lower()):
        raise RestoreError("Backup checksum mismatch.")
    try:
        sql = data.decode("utf-8")
    except UnicodeDecodeError:
        raise RestoreError("Backup is not a UTF-8 SQL export.") from None

    def authorize(action, arg1, arg2, database, trigger):
        if action in DENIED_ACTIONS:
            return sqlite3.SQLITE_DENY
        if action == sqlite3.SQLITE_PRAGMA and (arg1 or "").lower() not in ALLOWED_PRAGMAS:
            return sqlite3.SQLITE_DENY
        if action == sqlite3.SQLITE_FUNCTION and (arg2 or "").lower() in {
            "load_extension", "readfile", "writefile", "edit", "fts3_tokenizer",
        }:
            return sqlite3.SQLITE_DENY
        return sqlite3.SQLITE_OK

    db = sqlite3.connect(":memory:")
    try:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA temp_store=MEMORY")
        db.execute("PRAGMA foreign_keys=OFF")
        db.execute("PRAGMA max_page_count=65536")
        deadline = time.monotonic() + TIMEOUT_SECONDS
        db.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
        db.set_authorizer(authorize)
        db.executescript(sql)
        if db.in_transaction:
            raise RestoreError("SQL export ended with an incomplete transaction.")
        db.set_authorizer(None)
        tables = {row[0] for row in db.execute(
            "SELECT name FROM sqlite_schema WHERE type='table'"
        )}
        if not set(expected_tables).issubset(tables):
            raise RestoreError("Restored database is missing expected tables.")
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise RestoreError("SQLite integrity check failed.")
        if db.execute("PRAGMA foreign_key_check").fetchone() is not None:
            raise RestoreError("SQLite foreign key check failed.")
        return {"verified": True, "bytes": len(data), "expected_tables": len(set(expected_tables))}
    except sqlite3.Error:
        raise RestoreError("SQL restore or integrity validation failed.") from None
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sql", type=Path, help="Trusted, locally available SQL export")
    parser.add_argument("--sha256", required=True, help="Digest from separately verified backup metadata")
    parser.add_argument("--expect-table", action="append", required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(verify_restore(args.sql, args.sha256, args.expect_table)))
    except RestoreError as error:
        print(f"Restore rehearsal failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
