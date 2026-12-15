import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/otyapoint/logout/route.ts", import.meta.url), "utf8");

test("cross-origin logout rejects before writing cookie-clearing headers", () => {
  const originCheck = route.indexOf("if (!hasSameOrigin(request))");
  const cookieClear = route.indexOf("appendClearedSessionCookies(headers)");
  assert.notEqual(originCheck, -1);
  assert.ok(cookieClear > originCheck);
  assert.match(route.slice(originCheck, cookieClear), /return jsonResponse\(\{ error: "same_origin_required" \}, 403\)/);
});

test("logout requires identity-service revocation before clearing a live refresh cookie", () => {
  const refreshLookup = route.indexOf("const refreshToken = readCookie");
  const identityBinding = route.indexOf("if (!bindings?.OTYA_ID)");
  const upstreamCall = route.indexOf("upstream = await bindings.OTYA_ID.fetch");
  const failureGuard = route.indexOf("if (!upstream.ok && upstream.status !== 401)");
  const cookieClear = route.indexOf("appendClearedSessionCookies(headers)");

  assert.ok(refreshLookup >= 0);
  assert.ok(identityBinding > refreshLookup);
  assert.ok(upstreamCall > identityBinding);
  assert.ok(failureGuard > upstreamCall);
  assert.ok(cookieClear > failureGuard);
});

test("logout never reports success when server-side session revocation fails", () => {
  assert.match(route, /catch \{\s*return jsonResponse\(\{ error: "session_revocation_unavailable" \}, 503\);\s*\}/);
  assert.match(route, /if \(!upstream\.ok && upstream\.status !== 401\) \{\s*return jsonResponse\(\{ error: "session_revocation_unavailable" \}, upstream\.status >= 500 \? 503 : 502\);\s*\}/);
  assert.match(route, /return jsonResponse\(\{ ok: true \}, 200, headers\)/);
});
