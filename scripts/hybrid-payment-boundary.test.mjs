import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const config = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
test("Atlas canonical production config remains private Cloudflare D1 with OID", () => {
  assert.match(config, /^workers_dev = false$/m);
  assert.match(config, /^main = "backend\/src\/index\.mjs"$/m);
  assert.match(config, /\[\[d1_databases\]\]\s*binding = "DB"/);
  assert.match(config, /\[\[services\]\]\s*binding = "OID"\s*service = "oid"/);
});
test("payment/provider execution defaults remain disabled pending separate acceptance", () => {
  for (const flag of ["PAYMENT_EXECUTION_ENABLED", "PROVIDER_EXECUTION_ENABLED"]) {
    assert.match(config, new RegExp("^" + flag + ' = "false"$', "m"));
  }
});
