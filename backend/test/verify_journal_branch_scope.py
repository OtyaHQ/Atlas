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

db.execute("INSERT INTO companies(id,slug,display_name) VALUES ('co-1','otya','Otya')")
db.executemany(
    "INSERT INTO branches(id,company_id,branch_code,name) VALUES (?,?,?,?)",
    [("br-1","co-1","MAIN","Main"),("br-2","co-1","SHOP","Shop")],
)
db.execute(
    "INSERT INTO products(id,company_id,sku,name,selling_amount) VALUES ('p-1','co-1','SKU-1','Product',1000)"
)
db.execute(
    "INSERT INTO inventory_locations(id,company_id,branch_id,code,name) VALUES ('loc-2','co-1','br-2','SHOP','Shop stock')"
)
db.execute(
    "INSERT INTO stock_movements(id,company_id,product_id,location_id,movement_type,quantity_delta,quantity_after,unit_cost_amount,reference_type,reference_id,idempotency_key,actor_id,reason) "
    "VALUES ('move-2','co-1','p-1','loc-2','OPENING',10,10,500,'OPENING_STOCK','move-2','opening-move-2','owner','Opening stock')"
)
db.execute(
    "INSERT INTO sales(id,company_id,branch_id,receipt_number,status,subtotal_amount,total_amount,idempotency_key,actor_id) "
    "VALUES ('sale-2','co-1','br-2','SALE-2','DRAFT',1000,1000,'sale-key-2','owner')"
)
db.executemany(
    "INSERT INTO journal_entries(id,company_id,entry_number,source_type,source_id,status,currency,description,idempotency_key,created_by) "
    "VALUES (?,?,?,?,?,'DRAFT','UGX',?,?,?)",
    [
        ("j-sale","co-1","JRN-SALE","RETAIL_SALE","sale-2","Sale journal","j-sale-key","owner"),
        ("j-stock","co-1","JRN-STOCK","OPENING_STOCK","move-2","Opening stock journal","j-stock-key","owner"),
        ("j-company","co-1","JRN-COMPANY","CORPORATE_ADJUSTMENT","unmapped","Company journal","j-company-key","owner"),
    ],
)

migration = (ROOT / "schema" / "migrations" / "0014_journal_branch_scope.sql").read_text(encoding="utf-8")
db.executescript(migration)

columns = {row[1] for row in db.execute("PRAGMA table_info(journal_entries)")}
assert "branch_id" in columns
branches = dict(db.execute("SELECT id,branch_id FROM journal_entries"))
assert branches == {"j-sale":"br-2","j-stock":"br-2","j-company":None}, branches

indexes = {row[1] for row in db.execute("PRAGMA index_list(journal_entries)")}
assert "idx_journal_company_branch_created" in indexes
triggers = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='trigger'")}
assert {
    "journal_entry_branch_company_insert",
    "journal_entry_branch_company_update",
    "journal_entry_branch_delete_guard",
    "journal_entry_branch_identity_update_guard",
} <= triggers

# A journal may be explicitly company-level, but a supplied branch must belong
# to the same company. The trigger rejects unknown or cross-company branch IDs.
db.execute(
    "INSERT INTO journal_entries(id,company_id,branch_id,entry_number,source_type,source_id,description,idempotency_key,created_by) "
    "VALUES ('j-valid','co-1','br-1','JRN-VALID','MANUAL','manual-1','Branch journal','j-valid-key','owner')"
)
try:
    db.execute("UPDATE journal_entries SET branch_id='foreign-branch' WHERE id='j-valid'")
    raise AssertionError("A journal must not reference a branch outside its company")
except sqlite3.IntegrityError as error:
    assert "JOURNAL_BRANCH_COMPANY_MISMATCH" in str(error)

# A branch with historical journal entries cannot be physically deleted.
try:
    db.execute("DELETE FROM branches WHERE id='br-1'")
    raise AssertionError("A branch referenced by journal history must be retained")
except sqlite3.IntegrityError as error:
    assert "JOURNAL_BRANCH_HISTORY_RESTRICTED" in str(error)

# A branch id cannot be renamed while it is referenced by a journal entry.
try:
    db.execute("UPDATE branches SET id='br-1-renamed' WHERE id='br-1'")
    raise AssertionError("A branch referenced by journal history must retain its identity")
except sqlite3.IntegrityError as error:
    assert "JOURNAL_BRANCH_HISTORY_RESTRICTED" in str(error)

ledger = db.execute(
    "SELECT checksum_sha256 FROM opoint_schema_migrations WHERE version='0014_journal_branch_scope'"
).fetchone()
assert ledger == ("e55addab512b9fc71136cde4025887d735fca51b5f81a9a8c247e07237301472",), ledger
assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
print("PASS: journal branch attribution, safe historical backfill and branch/company integrity guards.")
