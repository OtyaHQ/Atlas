import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const offline = read("docs/LOCAL_OFFLINE_RETAIL_ARCHITECTURE.md");
const roadmap = read("docs/PRODUCT_GAP_REGISTER_AND_IMPLEMENTATION_ROADMAP.md");

test("historical offline topology is out of scope; retain a single authoritative ledger for resilience", () => {
  assert.match(offline, /\*\*Status:\*\* superseded historical distribution proposal/);
  assert.match(offline, /outside the 2026-12-21 company-only scope/);
  assert.match(offline, /one Opoint installation per customer company/i);
  assert.match(offline, /Local store server/);
  assert.match(offline, /Do not have multiple computers open a shared SQLite file over SMB\/NFS/);
  assert.match(offline, /The local server is the authoritative store instance/);
});

test("offline provider-dependent operations remain pending until authoritative reconciliation", () => {
  assert.match(offline, /A timeout is not a success or a failure/);
  assert.match(offline, /pending\/unknown until Opoint reconciles it/);
  assert.match(offline, /No cash or provider balance may be inferred from a client notification/);
  assert.match(roadmap, /Never allow offline agent cash-out, agency cash-in, float edits, payment success claims or settlement/);
});

test("offline browser and Android clients share the same server API and authorization", () => {
  assert.match(offline, /Android and OWeb use the same versioned Opoint API/);
  assert.match(offline, /server enforces company, branch, role and financial permissions/);
  assert.match(offline, /an offline draft is visibly different from a server-posted transaction/);
});

test("historical offline proposal preserves recovery safety and must not authorize a local identity deployment", () => {
  assert.match(offline, /no alternate authority, local identity system, separate company or provider execution is approved/);
  assert.match(offline, /must not require an OID network call or an Otya account/i);
  assert.match(offline, /Backups must be encrypted, integrity checked and restorable without Otya services/i);
  assert.match(offline, /production schema migration requires a verified backup/i);
  assert.match(offline, /Do not market the current Android or OWeb starter as a fully offline POS product/i);
});
