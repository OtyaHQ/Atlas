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
]
migration_path = ROOT / "schema" / "migrations" / "0013_company_governance_compliance.sql"
migration = migration_path.read_text(encoding="utf-8")
ddl = migration.split("-- Checksum covers the DDL above and excludes this migration-ledger insert.")[0]
expected_checksum = "edc0866e5e7db5c455a48b9572cfd37c72e03f97c0d731f5672f8ab371489687"
assert hashlib.sha256(ddl.encode("utf-8")).hexdigest() == expected_checksum

db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript(bootstrap)
for name in migration_paths:
    db.executescript((ROOT / "schema" / "migrations" / name).read_text(encoding="utf-8"))
db.executescript(migration)

tables = {
    row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")
}
required_tables = {
    "governance_documents", "company_legal_profiles", "company_legal_profile_events",
    "compliance_obligations", "compliance_obligation_events", "governance_document_events",
}
assert required_tables <= tables, required_tables - tables

triggers = {
    row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='trigger'")
}
required_triggers = {
    "governance_document_file_company_guard_insert",
    "governance_document_file_company_guard_update",
    "governance_document_independent_reviewer_guard",
    "governance_document_verification_guard",
    "company_legal_profile_evidence_guard_insert",
    "company_legal_profile_evidence_guard_update",
    "compliance_responsible_membership_guard_insert",
    "compliance_responsible_membership_guard_update",
    "compliance_filed_obligation_guard_insert",
    "compliance_filed_obligation_guard",
    "company_legal_profile_events_no_update",
    "company_legal_profile_events_no_delete",
    "governance_document_events_no_update",
    "governance_document_events_no_delete",
    "compliance_obligation_events_no_update",
    "compliance_obligation_events_no_delete",
}
assert required_triggers <= triggers, required_triggers - triggers

db.execute(
    "INSERT INTO companies(id,slug,display_name,legal_name) VALUES ('co-1','otya','Otya',NULL)"
)
db.execute(
    "INSERT INTO branches(id,company_id,branch_code,name) VALUES ('br-main','co-1','MAIN','Head Office')"
)
db.execute(
    "INSERT INTO staff_memberships(id,company_id,branch_id,identity_subject,display_name,email,role_key,status,created_by) "
    "VALUES ('owner-membership','co-1','br-main','owner-identity','Owner','owner@example.invalid','OWNER','ACTIVE','owner-identity')"
)
db.execute(
    "INSERT INTO stored_files(id,company_id,object_key,content_type,size_bytes,sha256,classification,uploaded_by) "
    "VALUES ('file-inc','co-1','private/company/inc.pdf','application/pdf',100,'a'*64,'CONFIDENTIAL','owner-identity')"
)
db.execute(
    "INSERT INTO governance_documents(id,company_id,stored_file_id,document_type,title,uploaded_by) "
    "VALUES ('doc-inc','co-1','file-inc','CERTIFICATE_OF_INCORPORATION','Certificate of incorporation','owner-identity')"
)

# Registration cannot be claimed before an independent reviewer verifies the evidence.
try:
    db.execute(
        "INSERT INTO company_legal_profiles(id,company_id,registered_name,legal_form,incorporation_status,incorporated_on,incorporation_document_id,updated_by) "
        "VALUES ('profile-1','co-1','Otya Holdings Limited','COMPANY_LIMITED_BY_SHARES','REGISTERED','2026-01-01','doc-inc','owner-identity')"
    )
    raise AssertionError("Unverified incorporation evidence must not support REGISTERED status")
except sqlite3.IntegrityError:
    pass

# The uploader cannot verify their own document.
try:
    db.execute(
        "UPDATE governance_documents SET verification_status='VERIFIED',verified_by='owner-identity',verified_at=CURRENT_TIMESTAMP,verification_reason='Checked' WHERE id='doc-inc'"
    )
    raise AssertionError("Self-verification must be rejected")
except sqlite3.IntegrityError:
    pass

db.execute(
    "UPDATE governance_documents SET verification_status='VERIFIED',verified_by='auditor-identity',verified_at=CURRENT_TIMESTAMP,verification_reason='Matched against issuer record' WHERE id='doc-inc'"
)
db.execute(
    "INSERT INTO governance_document_events(id,company_id,document_id,actor_id,event_type,next_status,reason,request_id) "
    "VALUES ('doc-event-1','co-1','doc-inc','auditor-identity','DOCUMENT_VERIFIED','VERIFIED','Matched against issuer record','req-1')"
)
db.execute(
    "INSERT INTO company_legal_profiles(id,company_id,registered_name,legal_form,incorporation_status,incorporated_on,incorporation_document_id,updated_by) "
    "VALUES ('profile-1','co-1','Otya Holdings Limited','COMPANY_LIMITED_BY_SHARES','REGISTERED','2026-01-01','doc-inc','owner-identity')"
)

# A public or zero-byte object cannot be registered as company evidence.
db.execute(
    "INSERT INTO stored_files(id,company_id,object_key,content_type,size_bytes,sha256,classification,uploaded_by) "
    "VALUES ('file-public','co-1','public/logo.png','image/png',20,'b'*64,'PUBLIC','owner-identity')"
)
try:
    db.execute(
        "INSERT INTO governance_documents(id,company_id,stored_file_id,document_type,title,uploaded_by) "
        "VALUES ('doc-public','co-1','file-public','OTHER','Public logo','owner-identity')"
    )
    raise AssertionError("Public files must not be accepted as governance evidence")
except sqlite3.IntegrityError:
    pass

# Applicability defaults to a human decision; a filing needs verified evidence.
db.execute(
    "INSERT INTO compliance_obligations(id,company_id,obligation_code,title,authority,category,applicability_status,workflow_status,created_by,updated_by) "
    "VALUES ('obl-1','co-1','UG-PDPO-ANNUAL-FY25-26','PDPO annual compliance report','PDPO','DATA_PROTECTION','UNVERIFIED','OPEN','owner-identity','owner-identity')"
)
try:
    db.execute(
        "UPDATE compliance_obligations SET applicability_status='APPLICABLE',workflow_status='FILED',completed_at=CURRENT_TIMESTAMP WHERE id='obl-1'"
    )
    raise AssertionError("A filing without verified evidence must be rejected")
except sqlite3.IntegrityError:
    pass

db.execute(
    "INSERT INTO stored_files(id,company_id,object_key,content_type,size_bytes,sha256,classification,uploaded_by) "
    "VALUES ('file-report','co-1','private/company/pdpo-report.pdf','application/pdf',100,'c'*64,'RESTRICTED','owner-identity')"
)
db.execute(
    "INSERT INTO governance_documents(id,company_id,stored_file_id,document_type,title,uploaded_by) "
    "VALUES ('doc-report','co-1','file-report','PDPO_ANNUAL_COMPLIANCE_REPORT','PDPO report submission evidence','owner-identity')"
)
db.execute(
    "UPDATE governance_documents SET verification_status='VERIFIED',verified_by='auditor-identity',verified_at=CURRENT_TIMESTAMP,verification_reason='Portal receipt and reporting period checked' WHERE id='doc-report'"
)
db.execute(
    "UPDATE compliance_obligations SET applicability_status='APPLICABLE',workflow_status='FILED',evidence_document_id='doc-report',completed_at=CURRENT_TIMESTAMP WHERE id='obl-1'"
)
assert db.execute("SELECT workflow_status FROM compliance_obligations WHERE id='obl-1'").fetchone() == ("FILED",)

# Governance and compliance event histories are append-only.
for table, identifier in [
    ("governance_document_events", "doc-event-1"),
]:
    try:
        db.execute("UPDATE " + table + " SET reason='tampered' WHERE id=?", (identifier,))
        raise AssertionError(table + " must be immutable")
    except sqlite3.IntegrityError:
        pass
try:
    db.execute("DELETE FROM compliance_obligation_events WHERE id='missing'")
except sqlite3.IntegrityError:
    raise
try:
    db.execute(
        "INSERT INTO compliance_obligation_events(id,company_id,obligation_id,actor_id,event_type,next_state_json,reason,request_id) "
        "VALUES ('obl-event-1','co-1','obl-1','owner-identity','STATUS_CHANGED','{}','Verified evidence filed','req-2')"
    )
    db.execute("UPDATE compliance_obligation_events SET reason='tampered' WHERE id='obl-event-1'")
    raise AssertionError("Compliance event history must be immutable")
except sqlite3.IntegrityError:
    pass

try:
    db.execute(
        "INSERT INTO governance_document_events(id,company_id,document_id,actor_id,event_type,next_status,reason,request_id) "
        "VALUES ('doc-event-duplicate','co-1','doc-inc','auditor-identity','DOCUMENT_VERIFIED','VERIFIED','duplicate attempt','req-3')"
    )
    raise AssertionError("One document may have only one event of each governance event type")
except sqlite3.IntegrityError:
    pass

assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert db.execute("PRAGMA foreign_key_check").fetchall() == []
assert db.execute(
    "SELECT checksum_sha256 FROM opoint_schema_migrations WHERE version='0013_company_governance_compliance'"
).fetchone() == (expected_checksum,)

print("PASS: legal registration evidence, independent document verification, applicability review, filed evidence, immutable events and migration checksum.")
