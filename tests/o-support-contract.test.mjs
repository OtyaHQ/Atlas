import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');
test('Atlas O support is staff-scoped and only reads the fixed public catalogue', () => {
  const route = read('app/api/otyapoint/o-support/route.ts');
  assert.match(route,/await getOtyaSession\(request\)/);
  assert.match(route,/!identity.emailVerified/);
  assert.match(route,/member.status === "ACTIVE"/);
  assert.match(route,/fetch\("https:\/\/api.otya.site\/v1\/support\/topics"/);
  assert.doesNotMatch(route,/authorization:|Bearer \$|accessToken/);
  assert.match(route,/size > 32768/);
  assert.match(read('app/workspace/workspace-client.tsx'), /membership.status === "ACTIVE" && <OSupportPanel/);
});
