import test from "node:test"
import assert from "node:assert/strict"
import { verifyStagingToken } from "./verify-staging-token.mjs"

const accountId = "a".repeat(32)
const token = "synthetic-test-token"
const now = Date.parse("2026-12-24T12:00:00Z")
const result = { id: "b".repeat(32), status: "active", expires_on: "2026-12-25T00:00:00Z" }
const response = (status, body) => new Response(JSON.stringify(body), { status })
const check = (status, body) => verifyStagingToken({ accountId, token, now, fetchImpl: async () => response(status, body) })

test("valid dedicated account token is verified using only the fixed read-only endpoint", async () => {
  let calls = 0
  await verifyStagingToken({ accountId, token, now, fetchImpl: async (url, options) => {
    calls++
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + accountId + "/tokens/verify")
    assert.equal(options.method, "GET")
    assert.equal(options.redirect, "error")
    assert.equal(options.headers.Authorization, "Bearer " + token)
    assert.ok(options.signal instanceof AbortSignal)
    return response(200, { success: true, result })
  } })
  assert.equal(calls, 1)
})

test("missing, malformed or untrusted account inputs never reach the network", async () => {
  for (const config of [{ accountId: "not-an-account", token }, { accountId, token: "" }, { accountId, token: "bad token" }]) {
    await assert.rejects(verifyStagingToken({ ...config, now, fetchImpl: async () => assert.fail("network requested") }), /Invalid|Missing/)
  }
})

test("rejected credentials, throttling and outages fail closed with redacted errors", async () => {
  for (const status of [401, 403, 404, 429, 500, 503]) {
    await assert.rejects(check(status, { error: token }), error => {
      assert.doesNotMatch(error.message, new RegExp(token))
      assert.match(error.message, /rejected|unavailable/)
      return true
    })
  }
})

test("inactive, expired, future and malformed responses fail closed", async () => {
  for (const bad of [
    { ...result, status: "disabled" },
    { ...result, expires_on: "2026-12-24T12:00:00Z" },
    { ...result, expires_on: "invalid" },
    { ...result, not_before: "2026-12-25T00:00:00Z" },
    { ...result, id: "" },
  ]) await assert.rejects(check(200, { success: true, result: bad }))
  await assert.rejects(check(200, { success: false, result }))
  await assert.rejects(verifyStagingToken({ accountId, token, now, fetchImpl: async () => new Response("not-json") }))
})

test("network exceptions cannot leak the token", async () => {
  await assert.rejects(verifyStagingToken({ accountId, token, now, fetchImpl: async () => { throw new Error(token) } }), error => {
    assert.doesNotMatch(error.message, new RegExp(token))
    assert.match(error.message, /unavailable/)
    return true
  })
})
