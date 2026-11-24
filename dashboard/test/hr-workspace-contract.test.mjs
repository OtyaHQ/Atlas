import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const route = readFileSync(resolve(root, "app/api/otya/workforce/route.ts"), "utf8");
const panel = readFileSync(resolve(root, "app/workforce/people-operations-panel.tsx"), "utf8");
const portal = readFileSync(resolve(root, "app/workforce/workforce-portal.tsx"), "utf8");
const hr = readFileSync(resolve(root, "../backend/src/hr.mjs"), "utf8");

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

test("HR separates staff membership from preboarding employment and protects lifecycle transitions", () => {
  assert.ok(hr.includes('const HR_ROLES = new Set(["OWNER", "ADMIN"])'));
  assert.ok(hr.includes("active_or_pending_company_membership_required"));
  assert.ok(hr.includes("'PREBOARDING'"));
  assert.ok(hr.includes("active_employment_requires_hire_date_and_active_membership"));
  assert.ok(hr.includes("EMPLOYMENT_TRANSITIONS"));
  assert.ok(hr.includes("owner_membership_transfer_required"));
});

test("leave, suspension and termination do not silently restore operational assignments", () => {
  assert.ok(hr.includes("UPDATE employee_assignments SET status='SUSPENDED'"));
  assert.ok(hr.includes("UPDATE employee_assignments SET status='ENDED'"));
  assert.ok(hr.includes("UPDATE staff_memberships SET status='SUSPENDED'"));
  assert.ok(hr.includes("UPDATE staff_memberships SET status='REVOKED'"));
  assert.ok(panel.includes("Review membership access and assignments separately"));
  assert.ok(panel.includes("Restore account"));
});

test("HR document links use same-company private storage and never expose object keys", () => {
  assert.ok(hr.includes("stored_files WHERE company_id=?1 AND id=?2"));
  assert.ok(hr.includes("private_company_file_required"));
  assert.ok(hr.includes("employee_documents"));
  assert.ok(!hr.includes("SELECT object_key"));
  assert.ok(panel.includes("Existing private file ID"));
  assert.ok(panel.includes("Link private document"));
});
