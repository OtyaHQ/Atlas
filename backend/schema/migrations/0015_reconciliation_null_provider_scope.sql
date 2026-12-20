-- SQLite treats NULL values as distinct in composite UNIQUE constraints.
-- Without this partial index, two provider-less reconciliations may be opened
-- for the same branch, type and business date.
CREATE UNIQUE INDEX IF NOT EXISTS idx_reconciliation_company_branch_type_date_without_provider
  ON reconciliation_sessions(company_id, branch_id, reconciliation_type, business_date)
  WHERE provider_code IS NULL;

-- Checksum covers the DDL above and excludes this migration-ledger insert.
INSERT INTO opoint_schema_migrations (version, checksum_sha256, applied_at)
VALUES ('0015_reconciliation_null_provider_scope', 'e26738095a686326cbfc5d4d2128d54cdbdc833dc81567b7ee23377afabd3472', CURRENT_TIMESTAMP);
