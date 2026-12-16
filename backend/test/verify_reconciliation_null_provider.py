from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript((ROOT / "schema" / "bootstrap.sql").read_text(encoding="utf-8"))
for name in [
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
]:
    db.executescript((ROOT / "schema" / "migrations" / name).read_text(encoding="utf-8"))

db.executescript((ROOT / "schema" / "migrations" / "0014_journal_branch_scope.sql").read_text(encoding="utf-8"))
db.execute("INSERT INTO companies(id,slug,display_name) VALUES ('co-1','otya','Otya')")
db.executemany(
    "INSERT INTO branches(id,company_id,branch_code,name) VALUES (?,?,?,?)",
    [("br-1","co-1","MAIN","Main"),("br-2","co-1","SHOP","Shop")],
)

migration = (ROOT / "schema" / "migrations" / "0015_reconciliation_null_provider_scope.sql").read_text(encoding="utf-8")
db.executescript(migration)

indexes = {row[1]: row[4] for row in db.execute("PRAGMA index_list(reconciliation_sessions)")}
assert indexes.get("idx_reconciliation_company_branch_type_date_without_provider") == 1, indexes

def insert_session(session_id, branch_id, reconciliation_type, provider_code, business_date):
    db.execute(
        "INSERT INTO reconciliation_sessions(id,company_id,branch_id,reconciliation_type,provider_code,business_date,expected_amount,counted_amount,difference_amount,prepared_by) "
        "VALUES (?,?,?,?,?,?,1000,1000,0,'owner')",
        (session_id,"co-1",branch_id,reconciliation_type,provider_code,business_date),
    )

# A single provider-less cash reconciliation is allowed for a branch/type/day.
insert_session("rec-1","br-1","RETAIL_CASH",None,"2026-12-16")

# A second provider-less record for the same business key must be rejected.
try:
    insert_session("rec-duplicate","br-1","RETAIL_CASH",None,"2026-12-16")
    raise AssertionError("Duplicate NULL-provider reconciliation must be rejected")
except sqlite3.IntegrityError as error:
    assert "UNIQUE constraint failed" in str(error)

# The same day in another branch and another day in this branch remain valid.
insert_session("rec-branch-2","br-2","RETAIL_CASH",None,"2026-12-16")
insert_session("rec-next-day","br-1","RETAIL_CASH",None,"2026-12-17")

# Different reconciliation types can coexist for the same branch/day.
insert_session("rec-bank","br-1","BANK",None,"2026-12-16")

# Provider-specific sessions keep the existing per-provider uniqueness rule.
insert_session("rec-mtn","br-1","PROVIDER_FLOAT","MTN_MOMO","2026-12-16")
insert_session("rec-airtel","br-1","PROVIDER_FLOAT","AIRTEL_MONEY","2026-12-16")
try:
    insert_session("rec-mtn-duplicate","br-1","PROVIDER_FLOAT","MTN_MOMO","2026-12-16")
    raise AssertionError("Duplicate provider-specific reconciliation must remain rejected")
except sqlite3.IntegrityError as error:
    assert "UNIQUE constraint failed" in str(error)

ledger = db.execute(
    "SELECT checksum_sha256 FROM opoint_schema_migrations WHERE version='0015_reconciliation_null_provider_scope'"
).fetchone()
assert ledger == ("e26738095a686326cbfc5d4d2128d54cdbdc833dc81567b7ee23377afabd3472",), ledger
assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
print("PASS: provider-less reconciliation sessions are unique per company, branch, type and business date.")
