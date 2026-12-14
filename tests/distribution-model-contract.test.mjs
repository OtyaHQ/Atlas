import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const readme = read("README.md");
const architecture = read("docs/ARCHITECTURE.md");
const distribution = read("docs/DISTRIBUTION_MODEL.md");
const adapters = read("docs/architecture/CUSTOMER_DATABASE_ADAPTERS.md");

test("Opoint preserves the existing Otya profile and documents isolated customer-owned installs", () => {
  for (const source of [readme, architecture, distribution]) {
    assert.match(source, /Otya ecosystem profile/i);
    assert.match(source, /customer-owned/i);
  }
  assert.match(readme, /installed independently by each customer company/);
  assert.match(distribution, /one Opoint installation per company/);
  assert.match(distribution, /no shared cross-company Opoint database/);
  assert.match(architecture, /existing Otya ecosystem profile/);
});

test("Opoint owns business persistence; Otya Engine local KV is not the business database", () => {
  assert.match(adapters, /Engine storage is not the Opoint database/i);
  assert.match(adapters, /relational business schema/i);
  assert.match(adapters, /PostgreSQL/);
  assert.match(adapters, /existing D1 profile is retained for the Otya-operated ecosystem deployment/i);
});

test("standalone database adapters are planned, not represented as implemented", () => {
  assert.match(adapters, /\*\*Status:\*\* design target/);
  assert.match(adapters, /no standalone PostgreSQL adapter is implemented/i);
  assert.match(architecture, /customer-managed PostgreSQL is the first planned server-database adapter/i);
});
