import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.mjs";

class BranchMemoryD1 {
  constructor(roleKey = "OWNER") {
    this.roleKey = roleKey;
    this.calls = [];
    this.idempotency = new Map();
    this.batchCount = 0;
    this.primaryBranch = null;
  }

  prepare(sql) {
    const statement = {
      sql,
      values: [],
      bind(...values) { this.values = [...values]; return this; },
      first: async () => {
        this.calls.push({ kind: "first", sql, values: [...statement.values] });
        if (sql.includes("FROM staff_memberships sm JOIN companies c")) {
          return {
            membership_id: "membership-1",
            company_id: "company-1",
            branch_id: "branch-main",
            display_name: "Synthetic Owner",
            email: "owner@example.invalid",
            role_key: this.roleKey,
            status: "ACTIVE",
            company_name: "Otya",
          };
        }
        if (sql.includes("FROM idempotency_records") && sql.includes("BRANCH_CREATE")) {
          return this.idempotency.get(statement.values[1]) || null;
        }
        if (sql.includes("FROM branches") && sql.includes("is_primary=1")) {
          return this.primaryBranch;
        }
        return null;
      },
      all: async () => {
        this.calls.push({ kind: "all", sql, values: [...this.values] });
        return { results: [] };
      },
      run: async () => {
        this.calls.push({ kind: "run", sql, values: [...this.values] });
        return { meta: { changes: 1 } };
      },
    };
    return statement;
  }

  async batch(statements) {
    this.batchCount += 1;
    this.calls.push({
      kind: "batch",
      statements: statements.map(statement => ({ sql: statement.sql, values: [...statement.values] })),
    });
    const idem = statements.find(statement => statement.sql.includes("INSERT INTO idempotency_records"));
    if (idem) {
      const [, , key, fingerprint, responseBody] = idem.values;
      this.idempotency.set(key, {
        request_fingerprint: fingerprint,
        response_status: 201,
        response_body_json: responseBody,
      });
    }
    return statements.map(() => ({ meta: { changes: 1 } }));
  }
}

function makeEnv(roleKey = "OWNER") {
  const DB = new BranchMemoryD1(roleKey);
  return {
    DB,
    OID: {
      async fetch() {
        return Response.json({
          ok: true,
          user_id: "identity-owner",
          email: "owner@example.invalid",
          email_verified: true,
        });
      },
    },
  };
}

function createRequest(body, key = "branch-create-0001") {
  return new Request("https://opoint.internal/v1/branches?companyId=company-1", {
    method: "POST",
    headers: {
      authorization: "Bearer synthetic-token",
      "content-type": "application/json",
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });
}

const branchInput = {
  branchCode: "SHOP-01",
  name: "City Centre Shop",
  district: "Kampala",
  townCouncil: "Central Division",
  locationLabel: "City Centre",
  publicPhone: "+256 700 123456",
  timezone: "Africa/Kampala",
  reason: "Open new retail and agency outlet",
};

test("only Owner/Admin can create a branch", async () => {
  const env = makeEnv("MANAGER");
  const response = await worker.fetch(createRequest(branchInput), env);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "owner_or_admin_required");
  assert.equal(env.DB.batchCount, 0);
});

test("branch creation provisions one inventory location and separate retail/agency cash drawers atomically", async () => {
  const env = makeEnv("OWNER");
  const response = await worker.fetch(createRequest(branchInput), env);
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.data.branch.branchCode, "SHOP-01");
  assert.equal(result.data.branch.isPrimary, true);
  assert.equal(result.data.inventoryLocation.code, "BR-SHOP-01-MAIN");
  assert.equal(result.data.cashDrawers.length, 2);
  assert.deepEqual(result.data.cashDrawers.map(drawer => drawer.workArea), ["RETAIL", "MOBILE_MONEY"]);
  assert.notEqual(result.data.cashDrawers[0].id, result.data.cashDrawers[1].id);
  assert.equal(env.DB.batchCount, 1);
  const statements = env.DB.calls.find(call => call.kind === "batch").statements;
  assert.equal(statements.filter(statement => statement.sql.includes("INSERT INTO ledger_accounts")).length, 2);
  assert.equal(statements.filter(statement => statement.sql.includes("INSERT INTO cash_accounts")).length, 2);
  assert.equal(statements.filter(statement => statement.sql.includes("INSERT INTO inventory_locations")).length, 1);
  assert.equal(statements.filter(statement => statement.sql.includes("INSERT INTO audit_events")).length, 1);
});

test("branch creation uses a stable idempotency replay and does not duplicate tills", async () => {
  const env = makeEnv("OWNER");
  const first = await worker.fetch(createRequest(branchInput), env);
  const firstBody = await first.json();
  const replay = await worker.fetch(createRequest(branchInput), env);
  const replayBody = await replay.json();
  assert.equal(first.status, 201);
  assert.equal(replay.status, 201);
  assert.equal(replayBody.idempotentReplay, true);
  assert.equal(replayBody.data.branch.id, firstBody.data.branch.id);
  assert.equal(env.DB.batchCount, 1);
});

test("an idempotency key cannot be reused with a different branch payload", async () => {
  const env = makeEnv("OWNER");
  await worker.fetch(createRequest(branchInput), env);
  const response = await worker.fetch(createRequest({ ...branchInput, name: "Different Shop" }), env);
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, "idempotency_key_reused_with_different_request");
  assert.equal(env.DB.batchCount, 1);
});

test("invalid timezone and missing idempotency key fail before any database writes", async () => {
  const env = makeEnv("OWNER");
  const invalid = await worker.fetch(createRequest({ ...branchInput, timezone: "Not/A_Timezone" }), env);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, "invalid_branch_timezone");
  const missingKey = await worker.fetch(createRequest(branchInput, ""), env);
  assert.equal(missingKey.status, 400);
  assert.equal((await missingKey.json()).error, "idempotency_key_required");
  assert.equal(env.DB.batchCount, 0);
});
