from pathlib import Path
import hashlib
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
bootstrap = (ROOT / "schema" / "bootstrap.sql").read_text(encoding="utf-8")
migration_paths = [
    "0004_staff_work_assignments.sql",
    "0005_enterprise_automation.sql",
    "0006_message_capture_and_receipts.sql",
    "0007_provider_operator_access.sql",
    "0008_staff_invitations.sql",
    "0009_cash_session_lifecycle.sql",
    "0010_provider_float_integrity.sql",
    "0011_single_company_guard.sql",
    "0012_branch_operations_metadata.sql",
    "0013_company_governance_compliance.sql",
]

db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript(bootstrap)

for path in migration_paths:
    sql = (ROOT / "schema" / "migrations" / path).read_text(encoding="utf-8")
    if path == "0011_single_company_guard.sql":
        assert hashlib.sha256(sql.encode("utf-8")).hexdigest() == (
            "75025e09e9d950fd69d852cc97cecd1fb41e94c80f0c6a5d415eea7b5d12b123"
        )
    db.executescript(sql)

index = db.execute(
    "SELECT sql FROM sqlite_master WHERE type='index' AND name='companies_single_company_guard'"
).fetchone()
assert index is not None, "Single-company unique index was not created"
assert index[0] == "CREATE UNIQUE INDEX companies_single_company_guard ON companies ((1))"

db.execute(
    "INSERT INTO companies(id,slug,display_name,legal_name) VALUES ('co-1','otya','Otya',NULL)"
)
try:
    db.execute(
        "INSERT INTO companies(id,slug,display_name,legal_name) VALUES ('co-2','another-company','Another Company',NULL)"
    )
    raise AssertionError("A second company must be rejected by the database guard")
except sqlite3.IntegrityError:
    pass

assert db.execute("SELECT COUNT(*) FROM companies").fetchone()[0] == 1
assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert db.execute("PRAGMA foreign_key_check").fetchall() == []

print("PASS: Opoint migration 0011 hash matches production and the database enforces exactly one company.")
