import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../app/login/login-form.tsx", import.meta.url), "utf8");

test("sign-in serializes submissions, freezes inputs and confirms identity before redirecting", () => {
  assert.match(source, /if \(inFlight\.current\) return;\s+inFlight\.current = true;/);
  assert.match(source, /signal: AbortSignal\.timeout\(30_000\)/);
  assert.match(source, /if \(!response\.ok \|\| result\.authenticated !== true\)/);
  assert.match(source, /finally \{\s+inFlight\.current = false;\s+setBusy\(false\)/);
  assert.match(source, /aria-busy=\{busy\}/);
  assert.match(source, /value=\{email\}\s+disabled=\{busy\}/);
  assert.match(source, /value=\{password\}\s+disabled=\{busy\}/);
  assert.match(source, /disabled=\{busy \|\| useRecovery\}/);
  assert.match(source, /disabled=\{busy \|\| !useRecovery\}/);
});
