import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const version = "4.173.1";
const operationalFiles = [
  "scripts/export-d1-backup.mjs",
  "scripts/apply-opoint-production-migrations.mjs",
  ".github/workflows/deploy-api.yml",
  ".github/workflows/opoint-backend-ci.yml",
  ".github/workflows/deploy-opoint-staging.yml",
  ".github/workflows/verify.yml",
  "cloudflare-api/staging/tests/contract.test.mjs",
  "backend/python/README.md",
];

test("all Opoint operational scripts and workflows use the reviewed Wrangler CLI version", () => {
  for (const path of operationalFiles) {
    const content = read(path);
    assert.ok(content.includes(`wrangler@${version}`), `${path} does not pin Wrangler ${version}`);
    assert.equal(content.includes("wrangler@4.159.0"), false, `${path} still pins the superseded Wrangler version`);
  }
});

test("standalone backup uses the scoped S3 interface while the exporter pins Wrangler", () => {
  const backupWorkflow = read(".github/workflows/backup-d1.yml");
  assert.ok(backupWorkflow.includes("aws --version"));
  assert.ok(!backupWorkflow.includes("r2 object put"));
  assert.ok(read("scripts/export-d1-backup.mjs").includes(`wrangler@${version}`));
});

test("local development uses the same reviewed Wrangler CLI version", () => {
  for (const path of ["scripts/dev-local.sh", "scripts/verify-local-development.sh"]) {
    const content = read(path);
    assert.ok(content.includes('WRANGLER_VERSION="4.173.1"'), path);
    assert.equal(content.includes("4.158.0"), false, path);
  }
});

test("production migration and backup entry points remain explicit and reviewed", () => {
  const migration = read("scripts/apply-opoint-production-migrations.mjs");
  const backup = read("scripts/export-d1-backup.mjs");
  assert.ok(migration.includes("wrangler@4.173.1"));
  assert.ok(backup.includes("wrangler@4.173.1"));
  assert.ok(migration.includes("Only the reviewed Opoint production migrations"));
  assert.ok(backup.includes("maxBytes: 512 * 1024 * 1024"));
  assert.ok(backup.includes("D1 export exceeds the configured 512 MiB safety limit"));
});
