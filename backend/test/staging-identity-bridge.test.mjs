import test from "node:test";
import assert from "node:assert/strict";
import staging from "../src/staging-entrypoint.mjs";

const token = "synthetic-stage-token-not-a-real-secret-1234";
function setup() {
  const calls = [];
  const env = {
    ENVIRONMENT: "staging",
    PAYMENT_EXECUTION_ENABLED: "false",
    PROVIDER_EXECUTION_ENABLED: "false",
    AI_ENABLED: "false",
    PHONE_VERIFICATION_ENABLED: "false",
    ACCOUNT_EVENT_EMAIL_ENABLED: "false",
    OID_STAGING_ACCESS_TOKEN: token,
    OID: { async fetch(req) {
      calls.push(req);
      return Response.json({ error: "unauthorized" }, { status: 401 });
    } },
  };
  return { env, calls };
}

test("staging rejects writes and non-acceptance routes", async () => {
  const { env, calls } = setup();
  assert.equal((await staging.fetch(new Request("https://stage/v1/me", { method: "POST" }), env)).status, 405);
  assert.equal((await staging.fetch(new Request("https://stage/v1/products"), env)).status, 404);
  assert.equal(calls.length, 0);
});

test("staging fails closed on unsafe configuration", async () => {
  const { env, calls } = setup();
  for (const name of ["ENVIRONMENT", "PAYMENT_EXECUTION_ENABLED", "PROVIDER_EXECUTION_ENABLED", "AI_ENABLED", "PHONE_VERIFICATION_ENABLED", "ACCOUNT_EVENT_EMAIL_ENABLED", "OID_STAGING_ACCESS_TOKEN", "OID"]) {
    assert.equal((await staging.fetch(new Request("https://stage/v1/me"), { ...env, [name]: undefined })).status, 503);
  }
  assert.equal(calls.length, 0);
});

test("staging forwards bearer plus configured stage-only secret to OID", async () => {
  const { env, calls } = setup();
  const response = await staging.fetch(new Request("https://stage/v1/me", {
    headers: { authorization: "Bearer synthetic-user-token", "x-oid-staging-token": "malicious-override" },
  }), env);
  assert.equal(response.status, 401);
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].url).pathname, "/auth/verify");
  assert.equal(calls[0].headers.get("authorization"), "Bearer synthetic-user-token");
  assert.equal(calls[0].headers.get("x-oid-staging-token"), token);
});

test("staging denies unauthenticated identity requests without contacting OID", async () => {
  const { env, calls } = setup();
  assert.equal((await staging.fetch(new Request("https://stage/v1/me"), env)).status, 401);
  assert.equal(calls.length, 0);
});

test("Quickteller staging receiver is disabled by default and cannot call identity", async () => {
  const { env, calls } = setup();
  const response = await staging.fetch(new Request("https://stage/v1/webhooks/quickteller", { method:"POST" }), env);
  assert.equal(response.status, 404);
  assert.equal(calls.length, 0);
});
