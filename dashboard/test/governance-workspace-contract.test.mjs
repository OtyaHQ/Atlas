import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const route = readFileSync(resolve(root, "app/api/otya/workforce/route.ts"), "utf8");
const panel = readFileSync(resolve(root, "app/workforce/governance-panel.tsx"), "utf8");
const portal = readFileSync(resolve(root, "app/workforce/workforce-portal.tsx"), "utf8");

test("company governance GET views require the authenticated active company membership", () => {
  assert.ok(route.includes('"governance-summary": "/v1/governance/summary"'));
  assert.ok(route.includes('"legal-profile": "/v1/governance/legal-profile"'));
  assert.ok(route.includes('"compliance-obligations": "/v1/governance/obligations"'));
  assert.ok(route.includes('if (!requireCompany(context.memberships, companyId))'));
  assert.ok(route.includes('target.pathname = "/v1/governance/obligations/"'));
});

test("governance writes are forwarded only through the authenticated same-origin workforce proxy", () => {
  assert.ok(route.includes('if (!isSameOriginRequest(request))'));
  assert.ok(route.includes('case "save-legal-profile"'));
  assert.ok(route.includes('case "create-compliance-obligation"'));
  assert.ok(route.includes('case "update-compliance-obligation"'));
  assert.ok(route.includes('case "register-governance-document"'));
  assert.ok(route.includes('case "verify-governance-document"'));
  assert.ok(route.includes('method = "PATCH"'));
});

test("governance workspace respects company role capabilities and evidence gates", () => {
  assert.ok(panel.includes('const canWrite = role === "OWNER" || role === "ADMIN"'));
  assert.ok(panel.includes('const canFile = canWrite || role === "ACCOUNTANT"'));
  assert.ok(panel.includes('const canVerify = canWrite || role === "AUDITOR"'));
  assert.ok(panel.includes('applicabilityStatus: "UNVERIFIED"'));
  assert.ok(panel.includes('evidenceDocumentId:evidenceSelections[item.id]'));
  assert.ok(panel.includes('Independent review required; you uploaded this file.'));
  assert.ok(panel.includes('File upload is not enabled on this screen.'));
});

test("only company owners, admins, accountants and auditors see governance navigation", () => {
  assert.ok(portal.includes('["OWNER", "ADMIN", "ACCOUNTANT", "AUDITOR"].includes'));
  assert.ok(portal.includes('tab === "governance" && canViewGovernance'));
  assert.ok(portal.includes('role={activeMembership?.role_key ?? ""} userId={identity?.userId ?? ""}'));
});
