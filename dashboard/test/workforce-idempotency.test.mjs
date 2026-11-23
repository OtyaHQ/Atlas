import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const route = readFileSync(resolve(root, "app/api/otya/workforce/route.ts"), "utf8");
const portal = readFileSync(resolve(root, "app/workforce/workforce-portal.tsx"), "utf8");

test("work-assignment idempotency key must come from the browser intent", () => {
  const createBlock = route.slice(route.indexOf('case "create-assignment"'), route.indexOf('case "assignment-status"'));
  assert.match(createBlock, /request\.headers\.get\("Idempotency-Key"\)/);
  assert.match(createBlock, /idempotency_key_required/);
  assert.match(createBlock, /headers\.set\("Idempotency-Key", idempotencyKey\)/);
  assert.doesNotMatch(createBlock, /crypto\.randomUUID\(\)/);
});

test("same unchanged assignment intent reuses its key until the API confirms success", () => {
  assert.match(portal, /useRef<\{ fingerprint: string; key: string \} \| null>/);
  assert.match(portal, /headers\.set\("Idempotency-Key", idempotencyKey\)/);
  const createBlock = portal.slice(portal.indexOf("async function createAssignment"), portal.indexOf("async function updateAssignment"));
  assert.match(createBlock, /const fingerprint = JSON\.stringify\(payload\)/);
  assert.match(createBlock, /assignmentAttempt\.current\.fingerprint !== fingerprint/);
  assert.match(createBlock, /await postAction\(payload, assignmentAttempt\.current\.key\)/);
  assert.ok(createBlock.indexOf("await postAction") < createBlock.indexOf("assignmentAttempt.current = null"));
});

test("dashboard exposes a deterministic test command for the isolated rehearsal", () => {
  const packageJson = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  assert.equal(packageJson.scripts.test, "node --test test/*.test.mjs");
});

test("first-company self-onboarding requires verified Otya email and a client idempotency key", () => {
  const createBlock = route.slice(route.indexOf('if (action === "create-company")'), route.indexOf('} else if (action === "accept-invitation")'));
  assert.match(createBlock, /context\.session\.identity\.emailVerified/);
  assert.match(createBlock, /request\.headers\.get\("Idempotency-Key"\)/);
  assert.match(createBlock, /path = "\/v1\/companies"/);
  assert.match(createBlock, /company_name_required/);
  assert.doesNotMatch(createBlock, /companyId|requireCompany/);
});

test("no-membership dashboard offers company creation and keeps invitation acceptance", () => {
  assert.match(portal, /async function submitCompany/);
  assert.match(portal, /companyCreateAttempt\.current\.fingerprint !== fingerprint/);
  assert.match(portal, /postAction<\{ company\?: \{ displayName\?: string; status\?: string \} \}>\(/);
  assert.match(portal, /Create your company workspace/);
  assert.match(portal, /Joining an existing company/);
  assert.match(portal, /Verify your Otya Account email/);
});
