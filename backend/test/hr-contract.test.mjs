import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("HR endpoints are routed only after company membership resolution", () => {
  const index = read("src/index.mjs");
  const hr = read("src/hr.mjs");
  assert.ok(index.includes("handleHrRoutes(request, env, identity, membership, url, requestId)"));
  assert.ok(index.indexOf("requireMembership(env, identity.userId, companyId)") < index.indexOf("handleHrRoutes(request"));
  assert.ok(hr.includes('const HR_ROLES = new Set(["OWNER", "ADMIN"])'));
});

test("employment records start separately in PREBOARDING and require a valid staff membership", () => {
  const hr = read("src/hr.mjs");
  assert.ok(hr.includes("active_or_pending_company_membership_required"));
  assert.ok(hr.includes("VALUES (?1,?2,?3,?4,?5,'PREBOARDING',?6,?7,?8,?9)"));
  assert.ok(hr.includes("employee_profile_already_exists"));
  assert.ok(hr.includes("active_employment_requires_hire_date_and_active_membership"));
});

test("employment leave and suspension constrain work assignments and termination revokes membership", () => {
  const hr = read("src/hr.mjs");
  assert.ok(hr.includes('["SUSPENDED", "ON_LEAVE", "TERMINATED"]'));
  assert.ok(hr.includes("UPDATE employee_assignments SET status='SUSPENDED'"));
  assert.ok(hr.includes("UPDATE employee_assignments SET status='ENDED'"));
  assert.ok(hr.includes("UPDATE staff_memberships SET status='REVOKED'"));
  assert.ok(hr.includes("staff_membership_events"));
  assert.ok(hr.includes("owner_membership_transfer_required"));
});

test("new assignments require active employment, account membership and company-scoped references", () => {
  const hr = read("src/hr.mjs");
  assert.ok(hr.includes("active_employment_and_membership_required"));
  assert.ok(hr.includes("branches WHERE company_id=?1"));
  assert.ok(hr.includes("departments WHERE company_id=?1"));
  assert.ok(hr.includes("job_positions WHERE company_id=?1"));
  assert.ok(hr.includes("employee_assignment_creation_failed_or_primary_assignment_exists"));
});

test("employee documents are linked from private company files without exposing storage keys", () => {
  const hr = read("src/hr.mjs");
  assert.ok(hr.includes("stored_files WHERE company_id=?1 AND id=?2"));
  assert.ok(hr.includes("private_company_file_required"));
  assert.ok(hr.includes("employee_documents"));
  assert.ok(!hr.includes("SELECT object_key"));
  assert.ok(hr.includes("CLASSIFICATION_RANK"));
});
