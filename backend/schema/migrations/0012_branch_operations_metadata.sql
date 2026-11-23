-- Opoint internal-company branch operating metadata.
-- Preserve the intentional single-company guard. Branches are physical operating locations within that company.

ALTER TABLE branches ADD COLUMN town_council TEXT;
ALTER TABLE branches ADD COLUMN location_label TEXT;
ALTER TABLE branches ADD COLUMN public_phone TEXT;
ALTER TABLE branches ADD COLUMN is_primary INTEGER NOT NULL DEFAULT 0
  CHECK (is_primary IN (0,1));

-- Mark the oldest active branch as the primary location when no primary exists.
UPDATE branches
   SET is_primary = 1
 WHERE id = (
   SELECT candidate.id
     FROM branches candidate
    WHERE candidate.status = 'ACTIVE'
      AND NOT EXISTS (
        SELECT 1 FROM branches current_primary
         WHERE current_primary.company_id = candidate.company_id
           AND current_primary.status = 'ACTIVE'
           AND current_primary.is_primary = 1
      )
    ORDER BY candidate.created_at, candidate.id
    LIMIT 1
 );

CREATE UNIQUE INDEX IF NOT EXISTS branches_one_active_primary_per_company
  ON branches(company_id)
  WHERE status = 'ACTIVE' AND is_primary = 1;

CREATE INDEX IF NOT EXISTS idx_branches_company_status_primary
  ON branches(company_id, status, is_primary, name);

CREATE TRIGGER IF NOT EXISTS branch_primary_status_guard
BEFORE UPDATE OF status ON branches
WHEN OLD.is_primary = 1 AND NEW.status <> 'ACTIVE'
BEGIN
  SELECT RAISE(ABORT, 'PRIMARY_BRANCH_MUST_BE_TRANSFERRED_BEFORE_CLOSURE');
END;

-- Checksum covers the DDL/backfill above and excludes this ledger insert.
INSERT INTO opoint_schema_migrations (version, checksum_sha256, applied_at)
VALUES ('0012_branch_operations_metadata', '7c1d7f871332ed5640a3434f3a1f8d850f27a82d12035943c02b033d92bcea60', CURRENT_TIMESTAMP);
