import test from "node:test";
import assert from "node:assert/strict";
import { handleFinanceRoutes } from "../src/finance.mjs";

function fixture(role, branch = null, active = true) {
  const queries = [];
  const env = { DB: { prepare(sql) {
    return { bind(...values) {
      queries.push({ sql, values });
      return {
        async first() {
          if (sql.includes("FROM branches WHERE")) return active ? { id: values[1] } : null;
          return {};
        },
        async all() { return { results: [] }; },
      };
    } };
  } } };
  const membership = { company_id: "company-test", role_key: role, branch_id: branch };
  async function request(path, headers = {}) {
    const req = new Request("https://example.invalid" + path, { headers });
    return handleFinanceRoutes(req, env, {}, membership, new URL(req.url), "test");
  }
  return { request, queries };
}

for (const role of ["ACCOUNTANT", "AUDITOR"]) {
  test(role + " uses its assigned branch by default", async () => {
    const { request, queries } = fixture(role, "branch-a");
    const response = await request("/v1/finance/records?kind=payments");
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).scope, {
      level: "BRANCH", branchId: "branch-a", branchFilterApplied: true,
    });
    assert.deepEqual(queries.at(-1).values, ["company-test", "branch-a"]);
  });
  test(role + " rejects a different selected branch", async () => {
    const { request, queries } = fixture(role, "branch-a");
    const response = await request("/v1/finance/overview?branchId=branch-b");
    assert.equal(response.status, 403);
    assert.equal(queries.length, 0);
  });
}
test("company-wide finance roles may select an active company branch", async () => {
  for (const role of ["OWNER", "ADMIN", "ACCOUNTANT", "AUDITOR"]) {
    const { request, queries } = fixture(role);
    const response = await request("/v1/finance/records?kind=expenses", { "x-branch-id": "branch-b" });
    assert.equal(response.status, 200);
    assert.deepEqual(queries.at(-1).values, ["company-test", "branch-b"]);
  }
});
test("conflicting branch inputs fail before database reads", async () => {
  const { request, queries } = fixture("OWNER");
  const response = await request("/v1/finance/overview?branchId=branch-a", { "x-branch-id": "branch-b" });
  assert.equal(response.status, 400);
  assert.equal(queries.length, 0);
});
test("inactive assigned branch fails closed", async () => {
  const { request, queries } = fixture("AUDITOR", "branch-a", false);
  const response = await request("/v1/finance/overview");
  assert.equal(response.status, 404);
  assert.equal(queries.length, 1);
});
test("invalid branch input and unauthorized role fail closed", async () => {
  const a = fixture("OWNER"), b = fixture("AGENT");
  assert.equal((await a.request("/v1/finance/overview?branchId=")).status, 400);
  assert.equal((await b.request("/v1/finance/overview")).status, 403);
  assert.equal(a.queries.length + b.queries.length, 0);
});
test("assigned branch applies to every branch-attributed overview query", async () => {
  const { request, queries } = fixture("ACCOUNTANT", "branch-a");
  const response = await request("/v1/finance/overview");
  assert.equal(response.status, 200);
  const data = (await response.json()).data;
  assert.equal(data.branchId, "branch-a");
  assert.equal(data.journals.scope, "BRANCH");
  for (const query of queries.filter(q => q.sql.includes("?2"))) {
    assert.deepEqual(query.values, ["company-test", "branch-a"]);
  }
});
