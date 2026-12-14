import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const readme = read("README.md");
const architecture = read("docs/ARCHITECTURE.md");
const distribution = read("docs/DISTRIBUTION_MODEL.md");
const adapters = read("docs/architecture/CUSTOMER_DATABASE_ADAPTERS.md");

test("Opoint preserves the existing Otya profile and defines isolated customer-owned installations", () => {
  for (const source of [readme, architecture, distribution]) {
    assert.match(source, /Otya ecosystem profile/);
    assert.match(source, /customer-owned/);
    assert.match(source, /one Opoint installation per customer company/);
  }
  assert.match(distribution, /not a shared cross-company Opoint database/);
  assert.match(distribution, /does not host the customer's business application or database by default/);
});

test("Opoint owns business persistence; Otya Engine local KV is not the business database", () => {
  assert.match(adapters, /Engine storage is not the Opoint database/i);
  assert.match(adapters, /relational business schema/i);
  assert.match(adapters, /PostgreSQL/);
  assert.match(adapters, /D1 remains the adapter for the existing ecosystem profile/);
});

test("standalone database adapters are planned, not represented as implemented", () => {
  assert.match(adapters, /Status: design target/);
  assert.match(adapters, /no standalone PostgreSQL adapter is implemented/i);
  assert.match(distribution, /customer-managed PostgreSQL is the first planned server-database adapter/i);
});
