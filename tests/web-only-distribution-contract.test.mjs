import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("Atlas is web-only and retained Flutter CI does not produce APKs", () => {
  assert.match(read("docs/ATLAS_TRANSITION.md"), /only new APK product/);
  assert.match(read("README.md"), /web-only workspace/);
  const workflow = read(".github/workflows/flutter-client.yml");
  assert.match(workflow, /flutter test/);
  assert.doesNotMatch(workflow, /flutter build apk|upload-artifact|flutter create/);
});
