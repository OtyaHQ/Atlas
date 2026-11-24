import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const route = readFileSync(resolve(root, "app/api/otya/workforce/route.ts"), "utf8");
const panel = readFileSync(resolve(root, "app/workforce/finance-control-panel.tsx"), "utf8");
const portal = readFileSync(resolve(root, "app/workforce/workforce-portal.tsx"), "utf8");

test("finance overview and records use the authenticated company workforce proxy", () => {
  assert.ok(route.includes('"finance-overview": "/v1/finance/overview"'));
  assert.ok(route.includes('"finance-records": "/v1/finance/records"'));
  assert.ok(route.includes('"finance-overview", "finance-records"'));
  assert.ok(route.includes('if (!requireCompany(context.memberships, companyId))'));
  assert.ok(route.includes('["expenses","purchases","reconciliations","journals","payments","cash-sessions","suppliers"]'));
});

test("finance section is restricted to Owner, Admin, Accountant and Auditor roles", () => {
  assert.ok(portal.includes('const canViewFinance = ["OWNER", "ADMIN", "ACCOUNTANT", "AUDITOR"]'));
  assert.ok(portal.includes('tab === "finance" && canViewFinance'));
  assert.ok(portal.includes('<FinanceControlPanel'));
});

test("finance dashboard distinguishes liabilities, sales, expense approvals and reconciliation exceptions", () => {
  assert.ok(panel.includes("Approved expenses"));
  assert.ok(panel.includes("Committed purchase orders"));
  assert.ok(panel.includes("Unresolved reconciliation difference"));
  assert.ok(panel.includes("Unresolved payment value"));
  assert.ok(panel.toLowerCase().includes("posted journal"));
  assert.ok(panel.includes("not profit"));
  assert.ok(panel.includes("not infer a bank balance"));
});

test("finance UI is read-only and does not disclose full provider or customer references", () => {
  assert.ok(!panel.includes('method:"POST"'));
  assert.ok(panel.includes("has_provider_reference"));
  assert.ok(panel.includes("References"));
  assert.ok(panel.includes("Sensitive provider references and customer identifiers are not shown"));
});
