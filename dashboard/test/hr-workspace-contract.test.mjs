import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const route = readFileSync(resolve(root, "app/api/otya/workforce/route.ts"), "utf8");
const panel = readFileSync(resolve(root, "app/workforce/people-operations-panel.tsx"), "utf8");
const portal = readFileSync(resolve(root, "app/workforce/workforce-portal.tsx"), "utf8");

test("HR data and employee detail routes are company-scoped through the workforce proxy", () => {
  assert.ok(route.includes('"hr-summary": "/v1/hr/summary"'));
  assert.ok(route.includes('"hr-reference-data": "/v1/hr/reference-data"'));
  assert.ok(route.includes('"hr-employees": "/v1/hr/employees"'));
  assert.ok(route.includes('view === "hr-employee-assignments"'));
  assert.ok(route.includes('view === "hr-employee-documents"'));
  assert.ok(route.includes('"hr-summary", "hr-reference-data", "hr-employees"'));
  assert.ok(route.includes('if (!requireCompany(context.memberships, companyId))'));
});

test("HR writes go through the authenticated same-origin proxy with bounded action fields", () => {
  assert.ok(route.includes('if (!isSameOriginRequest(request))'));
  assert.ok(route.includes('case "create-employee"'));
  assert.ok(route.includes('case "update-employee"'));
  assert.ok(route.includes('case "create-employee-assignment"'));
  assert.ok(route.includes('case "update-employee-assignment"'));
  assert.ok(route.includes('case "register-employee-document"'));
  assert.ok(route.includes('method = "PATCH"'));
});

test("people operations UI is visible only inside the Owner/Admin workforce workspace", () => {
  assert.ok(portal.includes('tab === "people"'));
  assert.ok(portal.includes('tab === "people" && isPrivileged'));
  assert.ok(portal.includes('<PeopleOperationsPanel'));
  assert.ok(panel.includes("onReasonChange(event.target.value)"));
});

test("preboarding and employment activation are presented as separate steps", () => {
  assert.ok(panel.includes("Create preboarding record"));
  assert.ok(panel.includes("Activation requires a hire date and active Opoint membership."));
  assert.ok(panel.includes("Enter a hire date before activating employment."));
});

test("leave, suspension and termination clearly communicate separate access consequences", () => {
  assert.ok(panel.includes("Leave"));
  assert.ok(panel.includes("Suspend"));
  assert.ok(panel.includes("Terminate"));
  assert.ok(panel.includes("Restore account"));
  assert.ok(panel.includes("Opoint membership and assignments"));
  assert.ok(panel.includes("assignments are suspended and account access remains separate"));
});

test("HR documents link existing private files rather than exposing uploads or storage keys", () => {
  assert.ok(panel.includes("Existing private file ID"));
  assert.ok(panel.includes("Link private document"));
  assert.ok(panel.includes("This screen does not upload documents."));
  assert.ok(!panel.includes("object_key"));
});
