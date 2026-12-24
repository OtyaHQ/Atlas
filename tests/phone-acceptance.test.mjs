import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
test('Atlas uses local system fonts, without remote font CSS', () => {
  assert.doesNotMatch(read('app/globals.css'), /fonts\.googleapis|fonts\.gstatic/);
  assert.match(read('app/globals.css'), /font-family:system-ui/);
});
test('phone navigation preserves existing governance and finance role conditions', () => {
  const source = read('dashboard/app/workforce/workforce-portal.tsx');
  const mobile = source.slice(source.indexOf('mobile-workforce-nav'), source.indexOf('</nav>', source.indexOf('mobile-workforce-nav')));
  assert.match(mobile, /canViewGovernance/);
  assert.match(mobile, /canViewFinance/);
  assert.match(mobile, /aria-pressed/);
  const css = read('dashboard/app/globals.css');
  assert.match(css, /\.mobile-workforce-nav \.tab \{[^}]*min-height:44px/);
  assert.match(css, /\.tabs \{ flex-wrap:wrap; \}/);
});
test('documentation does not advertise an unverified production staff URL', () => {
  assert.doesNotMatch(read('README.md'), /Atlas company workspace: https:\/\/opoint\.otya\.site/);
  assert.match(read('README.md'), /docs\/PHONE_ACCEPTANCE\.md/);
});
