// Quickteller Business notification evidence only. No payment execution or ledger writes.
const MAX_BYTES = 64 * 1024;
const EVENT_TYPES = new Set([
  "TRANSACTION.CREATED", "TRANSACTION.UPDATED", "TRANSACTION.COMPLETED",
  "SUBSCRIPTION.CREATED", "SUBSCRIPTION.TRANSACTION_SUCCESSFUL",
  "SUBSCRIPTION.TRANSACTION_FAILURE", "SUBSCRIPTION.CANCELLED",
  "LINK.TRANSACTION_SUCCESSFUL", "LINK.TRANSACTION_FAILURE",
  "INVOICE.TRANSACTION_SUCCESSFUL", "INVOICE.TRANSACTION_FAILURE",
]);
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
const reply = status => new Response(null, { status, headers: { "cache-control": "no-store" } });

async function boundedBytes(request) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

export async function handleQuicktellerStagingWebhook(request, env) {
  if (env.ENVIRONMENT !== "staging" || env.QUICKTELLER_WEBHOOK_MONITORING_ENABLED !== "true" ||
      env.PAYMENT_EXECUTION_ENABLED !== "false" || env.PROVIDER_EXECUTION_ENABLED !== "false") return reply(404);
  if (request.method !== "POST") return reply(405);
  if (!env.DB?.prepare || typeof env.QUICKTELLER_STAGING_WEBHOOK_SECRET !== "string" ||
      env.QUICKTELLER_STAGING_WEBHOOK_SECRET.length < 16) return reply(503);
  const signature = request.headers.get("x-interswitch-signature") || "";
  if (!/^[0-9a-f]{128}$/i.test(signature)) return reply(401);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(415);
  try {
    const raw = await boundedBytes(request);
    if (raw === null) return reply(413);
    const key = await crypto.subtle.importKey("raw", encoder.encode(env.QUICKTELLER_STAGING_WEBHOOK_SECRET),
      { name: "HMAC", hash: "SHA-512" }, false, ["verify"]);
    const signatureBytes = Uint8Array.from(signature.match(/../g), b => parseInt(b, 16));
    if (!await crypto.subtle.verify("HMAC", key, signatureBytes, raw)) return reply(401);
    let payload;
    try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)); }
    catch { return reply(400); }
    if (!payload || !EVENT_TYPES.has(payload.event) || typeof payload.uuid !== "string" ||
        !/^[A-Za-z0-9_-]{1,128}$/.test(payload.uuid) || !Number.isSafeInteger(payload.timestamp) ||
        payload.timestamp <= 0 || !payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) return reply(400);
    // The documented UUID can be a transaction reference shared across actions.
    // Hash the action identity separately from raw bytes, never persist customer data.
    const eventId = hex(await crypto.subtle.digest("SHA-256", encoder.encode(
      JSON.stringify([payload.uuid, payload.event, payload.timestamp]))));
    const digest = hex(await crypto.subtle.digest("SHA-256", raw));
    await env.DB.prepare(
      "INSERT INTO provider_webhook_inbox (id,provider_code,provider_event_id,event_type,payload_sha256,signature_valid,processing_status) " +
      "VALUES (?1,'QUICKTELLER',?2,?3,?4,1,'RECEIVED') ON CONFLICT(provider_code,provider_event_id) DO NOTHING"
    ).bind(crypto.randomUUID(), eventId, payload.event, digest).run();
    const existing = await env.DB.prepare(
      "SELECT payload_sha256 FROM provider_webhook_inbox WHERE provider_code='QUICKTELLER' AND provider_event_id=?1"
    ).bind(eventId).first();
    if (!existing) return reply(503);
    if (existing.payload_sha256 !== digest) return reply(409);
    return reply(200);
  } catch {
    // Never expose provider payloads, credentials or DB error details.
    return reply(503);
  }
}
