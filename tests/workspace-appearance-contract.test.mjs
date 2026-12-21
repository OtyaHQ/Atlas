import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("canonical workspace and all existing entry pages use the same scoped appearance selection", () => {
  for (const path of ["app/workspace/workspace-client.tsx","app/workspace/otp-sign-in.tsx","app/workspace/invitations/accept/accept-client.tsx"]) {
    const source = read(path);
    assert.match(source, /data-appearance=\{appearance\}/);
    assert.match(source, /<WorkspaceAppearanceControl\/>/);
    assert.doesNotMatch(source, /background: "#0c1422"|background: "#111e30"/);
    assert.doesNotMatch(source, /localStorage|sessionStorage/);
  }
  const prefs = read("app/workspace/appearance.tsx");
  assert.match(prefs,/const KEY = "opoint_web_appearance"/);
  assert.match(prefs,/function serverAppearance\(\): Appearance \{ return "light"; \}/);
  for(const mode of ["light","dark","system"]) assert.ok(prefs.includes('value="'+mode+'"'));
});

test("light default, explicit dark and device mode share semantic colors and reduced-motion rules", () => {
  const css = read("app/workspace/workspace-appearance.css");
  assert.match(css,/\.opoint-workspace-theme \{\s*color-scheme: light/);
  assert.match(css,/\[data-appearance="dark"\] \{\s*color-scheme: dark/);
  assert.match(css,/@media \(prefers-color-scheme: dark\) \{\s*\.opoint-workspace-theme\[data-appearance="system"\]/);
  assert.match(css,/prefers-reduced-motion: no-preference/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  const views = read("app/workspace/browser-views.css");
  assert.match(views,/var\(--workspace-panel\)/);
  assert.match(views,/var\(--workspace-danger\)/);
  assert.doesNotMatch(views,/#111e30|#f0f4fa/);
});
