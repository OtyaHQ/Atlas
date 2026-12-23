-- Review-only additive schema: no changes to financial or historical records.
-- Claim secrets are separate from public receipt verification tokens.
PRAGMA foreign_keys = ON;
-- Ephemeral, rotating checkout proof. Only the current code for an identity works.
CREATE TABLE IF NOT EXISTS customer_receipt_pairings (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  identity_subject TEXT NOT NULL CHECK(length(trim(identity_subject)) BETWEEN 1 AND 128),
  token_digest TEXT NOT NULL UNIQUE CHECK(length(token_digest)=64 AND token_digest NOT GLOB '*[^0-9a-f]*'),
  expires_at TEXT NOT NULL CHECK(datetime(expires_at) IS NOT NULL),
  PRIMARY KEY(company_id,identity_subject)
);
CREATE TABLE IF NOT EXISTS customer_receipt_claims (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  receipt_id TEXT NOT NULL,
  token_digest TEXT NOT NULL UNIQUE CHECK (length(token_digest)=64 AND token_digest NOT GLOB '*[^0-9a-f]*'),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CLAIMED','CANCELLED')),
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) BETWEEN 1 AND 128),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL CHECK (datetime(expires_at) IS NOT NULL AND datetime(expires_at)>datetime(created_at)),
  claim_origin TEXT NOT NULL DEFAULT 'HANDOFF' CHECK(claim_origin IN ('HANDOFF','PAIRING')),
  intended_identity_subject TEXT CHECK (intended_identity_subject IS NULL OR length(trim(intended_identity_subject)) BETWEEN 1 AND 128),
  claimed_identity_subject TEXT,
  claimed_at TEXT,
  cancelled_by TEXT,
  cancelled_at TEXT,
  FOREIGN KEY(company_id, receipt_id) REFERENCES issued_receipts(company_id,id) ON DELETE RESTRICT,
  CHECK (claim_origin<>'PAIRING' OR intended_identity_subject IS NOT NULL),
  CHECK (
    (status='PENDING' AND claimed_identity_subject IS NULL AND claimed_at IS NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
    OR (status='CLAIMED' AND claimed_identity_subject IS NOT NULL AND length(trim(claimed_identity_subject)) BETWEEN 1 AND 128 AND claimed_at IS NOT NULL
      AND datetime(claimed_at)>=datetime(created_at) AND datetime(claimed_at)<=datetime(expires_at)
      AND cancelled_at IS NULL AND cancelled_by IS NULL)
    OR (status='CANCELLED' AND claimed_identity_subject IS NULL AND claimed_at IS NULL AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND length(trim(cancelled_by)) BETWEEN 1 AND 128)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_receipt_live_claim
  ON customer_receipt_claims(company_id,receipt_id) WHERE status IN ('PENDING','CLAIMED');
CREATE INDEX IF NOT EXISTS idx_customer_receipt_identity
  ON customer_receipt_claims(claimed_identity_subject,company_id,claimed_at) WHERE status='CLAIMED';

-- Only issued completed retail receipts, or independently confirmed agency
-- records, can be offered for customer history. Pending or staff-reported
-- provider records cannot be represented as completed customer transactions.
CREATE VIEW IF NOT EXISTS customer_otya_receipt_sources AS
SELECT r.company_id,r.id
FROM issued_receipts r
WHERE (
  (r.source_type='SALE' AND EXISTS(SELECT 1 FROM sales s
    WHERE s.company_id=r.company_id AND s.id=r.source_id AND s.branch_id=r.branch_id
      AND r.receipt_kind='RETAIL_SALE'))
  OR (r.source_type='PROVIDER_TRANSACTION_RECORD' AND r.provider_status_at_issue='SUCCEEDED'
      AND r.evidence_level_at_issue IN ('STATEMENT_MATCHED','PROVIDER_FEED')
      AND r.receipt_kind='AGENCY_SERVICE' AND EXISTS (
        SELECT 1 FROM provider_transaction_records t
        JOIN provider_outlet_accounts a ON a.company_id=t.company_id AND a.id=t.provider_outlet_account_id
        WHERE t.company_id=r.company_id AND t.id=r.source_id AND t.branch_id=r.branch_id
          AND t.amount=r.total_amount AND t.currency=r.currency
          AND (a.scope_type='COMPANY' OR (a.scope_type='OUTLET' AND a.branch_id=t.branch_id))
          AND t.transaction_kind IN ('CASH_IN','CASH_OUT','AIRTIME','DATA','BILL_PAYMENT','MERCHANT_COLLECTION')
      ))
);
CREATE VIEW IF NOT EXISTS customer_claim_eligible_receipts AS
SELECT r.company_id,r.id FROM issued_receipts r
JOIN customer_otya_receipt_sources o ON o.company_id=r.company_id AND o.id=r.id
WHERE r.issue_status='ISSUED' AND (
  (r.source_type='SALE' AND EXISTS(SELECT 1 FROM sales s WHERE s.company_id=r.company_id AND s.id=r.source_id AND s.status='COMPLETED'))
  OR (r.source_type='PROVIDER_TRANSACTION_RECORD' AND EXISTS(
    SELECT 1 FROM provider_transaction_records t WHERE t.company_id=r.company_id AND t.id=r.source_id
      AND t.provider_status='SUCCEEDED' AND t.evidence_level IN ('STATEMENT_MATCHED','PROVIDER_FEED')
  ))
);
CREATE TRIGGER IF NOT EXISTS customer_receipt_claim_insert_guard
BEFORE INSERT ON customer_receipt_claims
BEGIN
  SELECT CASE WHEN NEW.status<>'PENDING' OR NOT EXISTS(
    SELECT 1 FROM customer_claim_eligible_receipts r WHERE r.company_id=NEW.company_id AND r.id=NEW.receipt_id
  ) THEN RAISE(ABORT,'RECEIPT_NOT_ELIGIBLE_FOR_CLAIM') END;
  SELECT CASE WHEN NEW.claim_origin='PAIRING' AND NOT EXISTS(
    SELECT 1 FROM customer_receipt_pairings p WHERE p.company_id=NEW.company_id
      AND p.identity_subject=NEW.intended_identity_subject AND p.token_digest=NEW.token_digest
      AND datetime(p.expires_at)>CURRENT_TIMESTAMP
  ) THEN RAISE(ABORT,'CHECKOUT_PAIRING_INVALID') END;
END;
-- A pairing is atomically consumed and linked to the verified customer.
-- The existing unique digest prevents replay across receipts, even after rotation.
CREATE TRIGGER IF NOT EXISTS customer_receipt_pairing_finalize
AFTER INSERT ON customer_receipt_claims WHEN NEW.claim_origin='PAIRING'
BEGIN
  UPDATE customer_receipt_claims SET status='CLAIMED',
    claimed_identity_subject=NEW.intended_identity_subject,claimed_at=CURRENT_TIMESTAMP
    WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS customer_receipt_claim_transition_guard
BEFORE UPDATE ON customer_receipt_claims
BEGIN
  SELECT CASE WHEN OLD.status<>'PENDING' OR NEW.status NOT IN ('CLAIMED','CANCELLED')
    OR NEW.id IS NOT OLD.id OR NEW.company_id IS NOT OLD.company_id OR NEW.receipt_id IS NOT OLD.receipt_id
    OR NEW.claim_origin IS NOT OLD.claim_origin OR NEW.token_digest IS NOT OLD.token_digest OR NEW.intended_identity_subject IS NOT OLD.intended_identity_subject OR NEW.created_at IS NOT OLD.created_at
    OR NEW.expires_at IS NOT OLD.expires_at OR NEW.created_by IS NOT OLD.created_by
    THEN RAISE(ABORT,'CLAIM_IMMUTABLE_OR_INVALID_TRANSITION') END;
  SELECT CASE WHEN NEW.status='CLAIMED' AND OLD.intended_identity_subject IS NOT NULL AND NEW.claimed_identity_subject IS NOT OLD.intended_identity_subject
    THEN RAISE(ABORT,'CLAIM_RECIPIENT_MISMATCH') END;
  SELECT CASE WHEN NEW.status='CLAIMED' AND (datetime(OLD.expires_at)<CURRENT_TIMESTAMP OR NOT EXISTS(
    SELECT 1 FROM customer_claim_eligible_receipts r WHERE r.company_id=NEW.company_id AND r.id=NEW.receipt_id
  )) THEN RAISE(ABORT,'RECEIPT_NOT_ELIGIBLE_FOR_CLAIM') END;
END;
CREATE TRIGGER IF NOT EXISTS customer_receipt_claim_no_delete
BEFORE DELETE ON customer_receipt_claims
BEGIN SELECT RAISE(ABORT,'RECEIPT_CLAIM_HISTORY_RETAINED'); END;
