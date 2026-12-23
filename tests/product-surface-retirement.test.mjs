import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
const path = p => new URL('../'+p,import.meta.url)
const read = p => readFileSync(path(p),'utf8')
test('Atlas is web only — no separate Android source or build pipeline',()=>{
  assert.equal(existsSync(path('apps/client')),false)
  assert.equal(existsSync(path('.github/workflows/flutter-client.yml')),false)
  assert.ok(existsSync(path('app/login/page.tsx')))
  assert.ok(existsSync(path('backend/src/index.mjs')))
})
test('No customer wallet product; operational provider float is distinct',()=>{
  const catalogue=read('docs/SERVICE_CATALOGUE_AND_NAVIGATION.md')
  assert.match(catalogue,/No Otya customer wallet, peer-to-peer transfer product, wallet funding, stored customer balance or personal wallet history/)
  assert.match(catalogue,/Otya's own agent float and reconciliation records only/)
  assert.doesNotMatch(catalogue,/wallet-to-wallet/)
})
