import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.mjs";

function makeRequest() {
  return new Request("https://opoint.internal/v1/companies", {
    method: "POST",
    headers: {
      authorization: "Bearer synthetic-oid-token",
      "content-type": "application/json",
      "idempotency-key": "owner-bootstrap-001",
    },
    body: JSON.stringify({
      displayName: "Otya",
      legalName: "Otya Ecosystem",
      branchName: "Main branch",
      ownerName: "Founder",
    }),
  });
}

function makeEnv(userId, ownerBinding, options = {}) {
  let databaseTouched = false;
  const database = {
    prepare() {
      databaseTouched = true;
      if (options.rejectDatabaseAccess) throw new Error("database must not be accessed");
      const statement = {
        bind() { return statement; },
        async first() { return null; },
      };
      return statement;
    },
    async batch(statements) {
      databaseTouched = true;
      return statements.map(() => ({ success: true }));
    },
  };

  return {
    env: {
      OID: {
        async fetch() {
          return Response.json({
            ok: true,
            user_id: userId,
            email: "founder@example.invalid",
            email_verified: true,
          });
        },
      },
      DB: database,
      ...(ownerBinding === undefined ? {} : { OTYAPOINT_BOOTSTRAP_OWNER_ID: ownerBinding }),
    },
    wasDatabaseTouched: () => databaseTouched,
  };
}

test("company creation fails closed when no approved first-owner identity is configured", async () => {
  const fixture = makeEnv("founder-oid-subject", undefined, { rejectDatabaseAccess: true });
  const response = await worker.fetch(makeRequest(), fixture.env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "owner_bootstrap_not_authorized" });
  assert.equal(fixture.wasDatabaseTouched(), false);
});

test("a verified but non-allowlisted OID identity cannot claim the first company", async () => {
  const fixture = makeEnv("ordinary-verified-user", "approved-founder-oid-subject", { rejectDatabaseAccess: true });
  const response = await worker.fetch(makeRequest(), fixture.env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "owner_bootstrap_not_authorized" });
  assert.equal(fixture.wasDatabaseTouched(), false);
});

test("the configured verified founder can create the single company through the idempotent bootstrap path", async () => {
  const fixture = makeEnv("approved-founder-oid-subject", {
    async get() { return "approved-founder-oid-subject"; },
  });
  const response = await worker.fetch(makeRequest(), fixture.env);
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.data.company.status, "SETUP");
  assert.equal(body.data.membership.role, "OWNER");
  assert.equal(body.data.membership.status, "ACTIVE");
  assert.equal(fixture.wasDatabaseTouched(), true);
});
