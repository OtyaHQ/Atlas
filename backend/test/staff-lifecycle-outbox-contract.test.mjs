import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("staff account email intent uses the existing durable outbox", () => {
  const source = read("src/staff-invitations.mjs");
  assert.ok(source.includes("accountEventOutboxInsert(env"));
  assert.ok(source.includes("'STAFF_ACCOUNT_EMAIL'"));
  assert.ok(source.includes("dispatchOpointStaffAccountOutbox"));
  assert.ok(source.includes("status='PROCESSING'"));
  assert.ok(source.includes("status='DELIVERED'"));
  assert.ok(source.includes("status='DEAD_LETTER'"));
});

test("scheduled delivery is explicitly disabled until OID staged acceptance", () => {
  const worker = read("src/index.mjs");
  const manifest = readFileSync(new URL("../../wrangler.toml", import.meta.url), "utf8");
  const schema = read("schema/bootstrap.sql");
  assert.ok(worker.includes("async scheduled("));
  assert.ok(worker.includes('env.ACCOUNT_EVENT_EMAIL_ENABLED === "true"'));
  assert.ok(worker.includes("dispatchOpointStaffAccountOutbox(env)"));
  assert.ok(manifest.includes('ACCOUNT_EVENT_EMAIL_ENABLED = "false"'));
  assert.ok(manifest.includes('crons = ["*/5 * * * *"]'));
  assert.ok(schema.includes("CREATE TABLE outbox_events"));
});
