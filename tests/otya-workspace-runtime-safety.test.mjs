import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Node tests use the actual BFF module with only the two runtime-only modules
// replaced. No real authentication service, provider or account is contacted.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,export%20{}", shortCircuit: true };
    if (specifier === "cloudflare:workers") {
      return { url: "data:text/javascript,export%20const%20env%3DglobalThis.__opointTestBindings", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { getOtyaSession, readJsonBody, ACCESS_COOKIE, REFRESH_COOKIE } =
  await import("../lib/server/otya-runtime.ts");
const calls = [];
let identity = { status: 200, body: { ok: true, user_id: "synthetic", email: "test@example.invalid", email_verified: true } };
let company = { data: { userId: "synthetic", memberships: [] } };
const reply = ({ status, body }) => Response.json(body, { status });
globalThis.__opointTestBindings = {
  OTYA_ID: { async fetch(req) {
    calls.push(new URL(req.url).pathname);
    return reply(identity);
  } },
  OPOINT_API: { async fetch(req) {
    calls.push(new URL(req.url).pathname);
    return Response.json(company);
  } },
};
const sessionRequest = () => new Request("https://opoint.invalid/session", {
  headers: { cookie: ACCESS_COOKIE + "=synthetic; " + REFRESH_COOKIE + "=synthetic-refresh" },
});
const verifiedIdentity = () => ({ status: 200, body: { ok: true, user_id: "synthetic", email: "test@example.invalid", email_verified: true } });

test("dashboard parser cancels an oversized streaming body even without Content-Length", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    pull(c) { c.enqueue(new Uint8Array(1024)); },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const result = await readJsonBody(new Request("https://opoint.invalid/sign-in", {
    method: "POST", body, duplex: "half",
  }), 2048);
  assert.deepEqual(result, { error: "request_too_large", status: 413 });
  assert.equal(cancelled, true);
});

test("temporary OID verify failures do not refresh or clear valid cookies", async () => {
  for (const status of [408, 425, 429, 500, 503, 404]) {
    identity = { status, body: { error: "unavailable" } };
    calls.length = 0;
    const result = await getOtyaSession(sessionRequest());
    assert.equal(result.status, 503);
    assert.equal(result.cookieHeaders.get("set-cookie"), null);
    assert.deepEqual(calls, ["/auth/verify"]);
  }
});

test("malformed verification response does not erase cookies or query memberships", async () => {
  identity = { status: 200, body: { ok: true } };
  calls.length = 0;
  const result = await getOtyaSession(sessionRequest());
  assert.equal(result.error, "identity_response_invalid");
  assert.equal(result.status, 503);
  assert.equal(result.cookieHeaders.get("set-cookie"), null);
  assert.deepEqual(calls, ["/auth/verify"]);
});

test("malformed or mismatched Opoint membership response cannot unlock owner setup", async () => {
  identity = verifiedIdentity();
  for (const body of [{}, { data: { userId: "other", memberships: [] } }, { data: { userId: "synthetic" } }, { data: { userId: "synthetic", memberships: [null] } }]) {
    company = body;
    const result = await getOtyaSession(sessionRequest());
    assert.equal(result.error, "company_response_invalid");
    assert.equal(result.status, 503);
  }
});

test("verified identity and matching empty membership list permit legitimate owner setup", async () => {
  identity = verifiedIdentity();
  company = { data: { userId: "synthetic", memberships: [] } };
  const result = await getOtyaSession(sessionRequest());
  assert.equal(result.authenticated, true);
  assert.deepEqual(result.session.memberships, []);
});

test.after(() => { hooks.deregister(); delete globalThis.__opointTestBindings; });
