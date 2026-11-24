from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
bootstrap = (ROOT / "schema" / "bootstrap.sql").read_text(encoding="utf-8")
migration_names = [
    "0004_staff_work_assignments.sql",
    "0005_enterprise_automation.sql",
    "0006_message_capture_and_receipts.sql",
    "0007_provider_operator_access.sql",
    "0008_staff_invitations.sql",
    "0009_cash_session_lifecycle.sql",
    "0010_provider_float_integrity.sql",
    "0011_single_company_guard.sql",
]

db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript(bootstrap)
for name in migration_names:
    db.executescript((ROOT / "schema" / "migrations" / name).read_text(encoding="utf-8"))

db.execute(
    "INSERT INTO companies(id,slug,display_name,legal_name) VALUES ('co-1','otya','Otya',NULL)"
)
db.executemany(
    "INSERT INTO branches(id,company_id,branch_code,name,created_at) VALUES (?,?,?,?,?)",
    [
        ("br-main", "co-1", "MAIN", "Head Office", "2026-01-01 00:00:00"),
        ("br-branch", "co-1", "SHOP-01", "Retail Shop", "2026-02-01 00:00:00"),
    ],
)
migration = (ROOT / "schema" / "migrations" / "0012_branch_operations_metadata.sql").read_text(encoding="utf-8")
db.executescript(migration)
db.executescript((ROOT / "schema" / "migrations" / "0013_company_governance_compliance.sql").read_text(encoding="utf-8"))

columns = {row[1] for row in db.execute("PRAGMA table_info(branches)")}
assert {"town_council", "location_label", "public_phone", "is_primary"} <= columns
primary = db.execute(
    "SELECT id FROM branches WHERE company_id='co-1' AND status='ACTIVE' AND is_primary=1"
).fetchall()
assert primary == [("br-main",)], primary

migration_row = db.execute(
    "SELECT checksum_sha256 FROM opoint_schema_migrations WHERE version='0012_branch_operations_metadata'"
).fetchone()
assert migration_row == ("7c1d7f871332ed5640a3434f3a1f8d850f27a82d12035943c02b033d92bcea60",)

indexes = {row[1] for row in db.execute("PRAGMA index_list(branches)")}
assert "branches_one_active_primary_per_company" in indexes
triggers = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='trigger'")}
assert "branch_primary_status_guard" in triggers

# A second active primary is forbidden.
try:
    db.execute("UPDATE branches SET is_primary=1 WHERE id='br-branch'")
    raise AssertionError("Only one active primary branch is allowed")
except sqlite3.IntegrityError:
    pass

# An active primary cannot be suspended/closed until it is deliberately transferred.
try:
    db.execute("UPDATE branches SET status='SUSPENDED' WHERE id='br-main'")
    raise AssertionError("Primary branch closure must be guarded")
except sqlite3.IntegrityError as error:
    assert "PRIMARY_BRANCH_MUST_BE_TRANSFERRED_BEFORE_CLOSURE" in str(error)

# A safe transfer is possible: demote the old primary, promote the new one, then close the old branch.
db.execute("UPDATE branches SET is_primary=0 WHERE id='br-main'")
db.execute("UPDATE branches SET is_primary=1 WHERE id='br-branch'")
db.execute("UPDATE branches SET status='CLOSED' WHERE id='br-main'")
assert db.execute(
    "SELECT id FROM branches WHERE company_id='co-1' AND status='ACTIVE' AND is_primary=1"
).fetchall() == [("br-branch",)]

# Migration 0011 remains in force: this internal platform must still contain one company only.
try:
    db.execute(
        "INSERT INTO companies(id,slug,display_name,legal_name) VALUES ('co-2','another','Another',NULL)"
    )
    raise AssertionError("Opoint must remain a single-company system")
except sqlite3.IntegrityError:
    pass

assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
print("PASS: branch metadata, primary-branch transfer guards and single-company invariant.")
