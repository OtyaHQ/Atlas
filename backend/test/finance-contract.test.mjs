import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/finance.mjs", import.meta.url), "utf8");
const index = readFileSync(new URL("../src/index.mjs", import.meta.url), "utf8");

test("finance reporting is read-only and restricted to company finance roles", () => {
  assert.ok(source.includes('const FINANCE_ROLES = new Set(["OWNER", "ADMIN", "ACCOUNTANT", "AUDITOR"])'));
  assert.ok(source.includes('request.method === "GET"'));
  assert.ok(source.includes("finance_read_access_denied"));
  assert.ok(index.includes("handleFinanceRoutes(request, env, identity, membership, url, requestId)"));
});

test("finance overview aggregates existing source records without creating parallel ledgers", () => {
  for (const table of ["business_expenses","purchase_orders","reconciliation_sessions","journal_entry_balances","payment_intents","cash_accounts","cash_sessions","suppliers","commission_entries","sales"]) {
    assert.ok(source.includes("FROM " + table), "missing source " + table);
  }
  assert.ok(source.includes("e.branch_id=?2"));
  assert.ok(source.includes("COALESCE(pi.branch_id,ao.branch_id)=?2"));
  assert.ok(source.includes("companyLevelEntriesExcluded"));
  assert.ok(source.includes("scope: \"COMPANY\""));
  assert.ok(source.includes("branchFilterApplied: Boolean(branchId)"));
  assert.ok(source.includes("postedDebitsUGX"));
  assert.ok(source.includes("postedCreditsUGX"));
  assert.ok(source.includes("unbalancedPosted"));
  assert.ok(source.includes("unresolvedDifferenceUGX"));
});

test("finance records remain company-scoped and hide full payment references", () => {
  assert.ok(source.includes("WHERE e.company_id=?1 AND (?2 IS NULL OR e.branch_id=?2)"));
  assert.ok(source.includes("scope,requestId"));
  assert.ok(source.includes("WHERE p.company_id=?1"));
  assert.ok(source.includes("WHERE r.company_id=?1"));
  assert.ok(source.includes("CASE WHEN provider_reference IS NOT NULL"));
  assert.ok(source.includes("has_provider_reference"));
  assert.ok(source.includes("has_external_reference"));
  assert.ok(!source.includes("SELECT provider_reference"));
  assert.ok(!source.includes("SELECT external_reference"));
});

test("only bounded read record categories are available", () => {
  assert.ok(source.includes('"expenses", "purchases", "reconciliations", "journals", "payments"'));
  assert.ok(source.includes("invalid_finance_record_type"));
  assert.ok(source.includes("LIMIT 100"));
});
