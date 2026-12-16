-- Add explicit branch attribution to the internal double-entry journal.
-- The source schema did not store a branch on journal entries, so historical
-- entries are backfilled only where their source record has an unambiguous
-- branch. Corporate/unmapped entries remain NULL and are surfaced separately
-- in branch finance reports rather than being assigned by guesswork.

ALTER TABLE journal_entries ADD COLUMN branch_id TEXT;

-- Retail sale journals are attributable to the branch that owns the sale.
UPDATE journal_entries
   SET branch_id = (
     SELECT s.branch_id
       FROM sales s
      WHERE s.company_id = journal_entries.company_id
        AND s.id = journal_entries.source_id
   )
 WHERE source_type = 'RETAIL_SALE'
   AND EXISTS (
     SELECT 1 FROM sales s
      WHERE s.company_id = journal_entries.company_id
        AND s.id = journal_entries.source_id
   );

-- Opening stock journals use a stock movement as their source. The movement's
-- inventory location carries the branch ownership.
UPDATE journal_entries
   SET branch_id = (
     SELECT il.branch_id
       FROM stock_movements sm
       JOIN inventory_locations il
         ON il.company_id = sm.company_id
        AND il.id = sm.location_id
      WHERE sm.company_id = journal_entries.company_id
        AND sm.id = journal_entries.source_id
   )
 WHERE source_type = 'OPENING_STOCK'
   AND EXISTS (
     SELECT 1
       FROM stock_movements sm
       JOIN inventory_locations il
         ON il.company_id = sm.company_id
        AND il.id = sm.location_id
      WHERE sm.company_id = journal_entries.company_id
        AND sm.id = journal_entries.source_id
   );

CREATE INDEX IF NOT EXISTS idx_journal_company_branch_created
  ON journal_entries(company_id, branch_id, created_at DESC);

-- Branch ownership is optional for legitimate company-level entries, but when
-- present it must refer to a branch belonging to the same Opoint company.
CREATE TRIGGER IF NOT EXISTS journal_entry_branch_company_insert
BEFORE INSERT ON journal_entries
WHEN NEW.branch_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM branches b
    WHERE b.company_id = NEW.company_id
      AND b.id = NEW.branch_id
 )
BEGIN
  SELECT RAISE(ABORT, 'JOURNAL_BRANCH_COMPANY_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS journal_entry_branch_company_update
BEFORE UPDATE OF company_id, branch_id ON journal_entries
WHEN NEW.branch_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM branches b
    WHERE b.company_id = NEW.company_id
      AND b.id = NEW.branch_id
 )
BEGIN
  SELECT RAISE(ABORT, 'JOURNAL_BRANCH_COMPANY_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS journal_entry_branch_delete_guard
BEFORE DELETE ON branches
WHEN EXISTS (
  SELECT 1 FROM journal_entries e
   WHERE e.company_id = OLD.company_id
     AND e.branch_id = OLD.id
)
BEGIN
  SELECT RAISE(ABORT, 'JOURNAL_BRANCH_HISTORY_RESTRICTED');
END;

CREATE TRIGGER IF NOT EXISTS journal_entry_branch_identity_update_guard
BEFORE UPDATE OF id, company_id ON branches
WHEN (NEW.id <> OLD.id OR NEW.company_id <> OLD.company_id)
 AND EXISTS (
   SELECT 1 FROM journal_entries e
    WHERE e.company_id = OLD.company_id
      AND e.branch_id = OLD.id
 )
BEGIN
  SELECT RAISE(ABORT, 'JOURNAL_BRANCH_HISTORY_RESTRICTED');
END;

-- Checksum covers the DDL/backfill above and excludes this migration-ledger insert.
INSERT INTO opoint_schema_migrations (version, checksum_sha256, applied_at)
VALUES ('0014_journal_branch_scope', '1e4af0732bc9ed4fbba1cc04fde2ea43812b6dbf50f1917614522d76d2aeea69', CURRENT_TIMESTAMP);
