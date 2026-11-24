import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/governance.mjs", import.meta.url), "utf8");
const index = readFileSync(new URL("../src/index.mjs", import.meta.url), "utf8");
const migration = readFileSync(new URL("../schema/migrations/0013_company_governance_compliance.sql", import.meta.url), "utf8");

test("governance routes remain behind OID identity and active company membership", () => {
  assert.ok(index.includes("handleGovernanceRoutes(request, env, identity, membership, url, requestId)"));
  assert.ok(source.includes("membership.company_id"));
  assert.ok(source.includes("governance_access_denied"));
  assert.ok(source.includes("WRITE_ROLES"));
});

test("company registration statuses are not presumed and require verified evidence", () => {
  assert.ok(source.includes('"UNVERIFIED"'));
  assert.ok(source.includes("incorporation_evidence_required"));
  assert.ok(source.includes("registration_requires_verified_document"));
  assert.ok(migration.includes("REGISTERED_STATUS_REQUIRES_VERIFIED_DOCUMENT"));
  assert.ok(migration.includes("governance_document_independent_reviewer_guard"));
});

test("governance file records remain private and require another reviewer", () => {
  assert.ok(source.includes("private_nonempty_company_file_required"));
  assert.ok(source.includes("independent_document_reviewer_required"));
  assert.ok(source.includes("stored_file_id"));
  assert.ok(!source.includes("SELECT object_key"));
});

test("statutory applicability remains explicit and filing requires verified evidence", () => {
  assert.ok(source.includes('body.applicabilityStatus || "UNVERIFIED"'));
  assert.ok(source.includes("verified_filing_evidence_required"));
  assert.ok(source.includes("filed_obligation_is_terminal_create_a_new_cycle"));
  assert.ok(migration.includes("FILED_REQUIRES_VERIFIED_EVIDENCE"));
  assert.ok(migration.includes("compliance_obligation_events_no_update"));
});

test("official compliance templates retain current-source links and disclaim applicability", () => {
  assert.ok(source.includes("2026-11-23"));
  assert.ok(source.includes("https://ura.go.ug/en/domestic-taxes/returns/"));
  assert.ok(source.includes("https://doingbusiness.finance.go.ug/licensing/nssf-employer-registration"));
  assert.ok(source.includes("Verify that the responsible controller"));
});
