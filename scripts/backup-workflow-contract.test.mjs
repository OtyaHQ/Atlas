import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const workflow = readFileSync(new URL("../.github/workflows/backup-d1.yml", import.meta.url), "utf8")

test("production D1 export receives the dedicated Cloudflare token through Wrangler's expected variable", () => {
  const exportStep = workflow.slice(workflow.indexOf("      - name: Export a consistent D1 SQL snapshot"), workflow.indexOf("      - name: Install the pinned Wrangler CLI"))
  assert.match(exportStep, /CLOUDFLARE_ACCOUNT_ID:\s*\$\{\{ vars\.CLOUDFLARE_ACCOUNT_ID \}\}/)
  assert.match(exportStep, /CLOUDFLARE_API_TOKEN:\s*\$\{\{ secrets\.OTYAPOINT_BACKUP_CLOUDFLARE_API_TOKEN \}\}/)
  assert.doesNotMatch(exportStep, /OTYAPOINT_BACKUP_CLOUDFLARE_API_TOKEN:\s*\$\{\{/)
  assert.match(exportStep, /node scripts\/export-d1-backup\.mjs/)
})

test("backup stays restricted to canonical Opoint D1 and private R2 checksum verification", () => {
  assert.match(workflow, /refs\/heads\/main/)
  assert.match(workflow, /sha256sum/)
  assert.match(workflow, /r2 object put/)
  assert.match(workflow, /r2 object get/)
  assert.match(workflow, /EXPECTED_SHA256/)
  assert.match(workflow, /EXPECTED_BYTES/)
  assert.match(workflow, /workflow_dispatch:/)
  assert.doesNotMatch(workflow, /^\s+schedule:/m)
})
