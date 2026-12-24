import { pathToFileURL } from "node:url"

// Only verify the dedicated account token. Never print the credential, token
// identifier, provider response body, or authorization header.
export async function verifyStagingToken({ accountId, token, fetchImpl = fetch, now = Date.now() }) {
  if (!/^[a-f0-9]{32}$/.test(accountId || "")) throw new Error("Invalid Cloudflare staging account ID")
  if (typeof token !== "string" || !token.trim() || /\s/.test(token)) throw new Error("Missing or malformed dedicated staging token")
  let response
  try {
    response = await fetchImpl("https://api.cloudflare.com/client/v4/accounts/" + accountId + "/tokens/verify", {
      method: "GET", headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(15000), redirect: "error",
    })
  } catch {
    throw new Error("Cloudflare staging token verification unavailable; retry later")
  }
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new Error("Cloudflare rejected the dedicated staging account token; check expiry, account and secret")
  }
  if (response.status === 429 || response.status >= 500) {
    throw new Error("Cloudflare staging token verification unavailable; retry later")
  }
  const body = await response.json().catch(() => null)
  const result = body?.result
  if (!response.ok || body?.success !== true || result?.status !== "active" || !/^[a-f0-9]{32}$/.test(result?.id || "")) {
    throw new Error("Dedicated staging account token is inactive or cannot be verified")
  }
  if (result.expires_on != null && (!Number.isFinite(Date.parse(result.expires_on)) || Date.parse(result.expires_on) <= now)) {
    throw new Error("Dedicated staging account token has expired or has invalid expiry")
  }
  if (result.not_before != null && (!Number.isFinite(Date.parse(result.not_before)) || Date.parse(result.not_before) > now)) {
    throw new Error("Dedicated staging account token is not yet valid")
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await verifyStagingToken({
      accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
      token: process.env.CLOUDFLARE_API_TOKEN_STAGING,
    })
    console.log("Dedicated staging account token is active. Worker scope and isolation checks still required.")
  } catch (error) {
    console.error("::error::" + error.message)
    process.exitCode = 1
  }
}
