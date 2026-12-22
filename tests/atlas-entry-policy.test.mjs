import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atlasEntryPolicy, privateAtlasHeaders } from "../lib/atlas-entry-policy.mjs";
const route = (path, method = "GET", host = "https://atlas.invalid", development = false) => atlasEntryPolicy(new URL(path, host), method, development);

test("deployed Atlas root and legacy login use the OID front door", () => {
  assert.deepEqual(route("/"), { kind: "redirect", target: "/workspace" });
  assert.deepEqual(route("/login?next=/admin"), { kind: "redirect", target: "/workspace/sign-in" });
  assert.equal(route("/login", "POST").kind, "deny-method");
  for (const p of ["/workspace", "/workspace/sign-in", "/workspace/invitations/accept", "/api/otyapoint/session", "/api/otyapoint/workforce/invitations"]) {
    assert.equal(route(p).kind, "workspace");
  }
});
test("legacy auth, APIs and staff pages cannot be selected in deployed Atlas", () => {
  for (const p of ["/inventory", "/admin", "/api/auth/sign-in", "/api/products", "/workspace-other", "/api/otyapoint-other", "/api/products/sample.png"]) {
    assert.equal(route(p).kind, "not-found", p);
    assert.equal(route(p, "GET", "http://localhost:3000", false).kind, "not-found", p);
  }
  assert.equal(route("/inventory", "GET", "http://127.0.0.1:3000", true).kind, "legacy-local");
  assert.equal(route("/inventory", "GET", "https://atlas.invalid", true).kind, "not-found");
});
test("private workspace responses do not permit indexing, framing or shared caching", () => {
  assert.equal(route("/robots.txt").kind, "robots");
  assert.equal(route("/otya-master-icon.png").kind, "workspace");
  assert.equal(route("/otya-master-icon.png", "POST").kind, "deny-method");
  const headers = new Headers();
  privateAtlasHeaders(headers);
  assert.match(headers.get("cache-control"), /no-store/);
  assert.match(headers.get("x-robots-tag"), /noindex/);
  assert.equal(headers.get("x-frame-options"), "DENY");
  const middleware = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  assert.ok(middleware.indexOf('atlasEntryPolicy(new URL(request.url)') < middleware.indexOf("process.env.NEXT_PUBLIC_SUPABASE_URL"));
  assert.match(middleware, /entry.kind !== "legacy-local"/);
  assert.match(middleware, /privateAtlasHeaders\(response.headers\)/);
});

test("legacy server actions and staff data lookups retain an independent deployment guard", () => {
  for (const [path, target] of [["lib/auth.ts", "/workspace"], ["app/login/actions.ts", "/workspace/sign-in"], ["app/login/page.tsx", "/workspace/sign-in"]]) {
    const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
    assert.ok(source.includes('if (process.env.NODE_ENV !== "development") redirect("' + target + '");'));
  }
});
