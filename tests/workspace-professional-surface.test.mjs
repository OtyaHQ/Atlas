import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workspaceRequestFeedback } from "../app/workspace/workspace-request-feedback.ts";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("workspace failures use safe feedback and uncertain writes never encourage automatic retries", () => {
  assert.match(workspaceRequestFeedback(403, true), /permission/);
  assert.match(workspaceRequestFeedback(429, false), /Wait/);
  for (const status of [0, 502, 503, 504]) {
    assert.match(workspaceRequestFeedback(status, true), /temporarily unavailable/);
    assert.match(workspaceRequestFeedback(status, false), /Check the workspace before repeating/);
  }
  const source = read("app/workspace/workspace-client.tsx");
  assert.doesNotMatch(source, /payload\.error/);
  assert.match(source, /readOnly \? AbortSignal\.timeout\(15000\) : undefined/);
  assert.match(source, /response\.status === 401/);
  assert.match(source, /role="alert"/);
});
test("the canonical staff entries use the existing product logo and mobile-friendly controls", () => {
  for (const path of ["app/workspace/workspace-client.tsx","app/workspace/otp-sign-in.tsx","app/workspace/invitations/accept/accept-client.tsx"]) {
    const source = read(path);
    assert.match(source, /assets\.otya\.site\/brand\/otya\/v4\/icons\/opoint\.webp/);
    assert.doesNotMatch(source, /<div style=\{mark\}>O<\/div>/);
  }
  const css = read("app/workspace/workspace-appearance.css");
  assert.match(css, /\.opoint-workspace-brand-mark/);
  assert.match(css, /min-height: 44px/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
