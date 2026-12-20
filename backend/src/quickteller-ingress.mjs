// Staging ingress only: no identity, database, ledger or payment bindings.
const PATH = "/v1/webhooks/quickteller";
const LIMIT = 64 * 1024;
const reply = status => new Response(null, {status, headers: {"cache-control":"no-store"}});
async function readBounded(request) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > LIMIT)) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > LIMIT) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  return bytes;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (env.ENVIRONMENT !== "staging" || env.QUICKTELLER_INGRESS_ENABLED !== "true" ||
        url.pathname !== PATH || url.search) return reply(404);
    if (request.method !== "POST") return reply(405);
    // Defense in depth: the dedicated proxied hostname must also enforce a zone WAF IP allowlist.
    // Never trust X-Forwarded-For, and keep closed until the provider IP list is configured.
    const allowed = (env.QUICKTELLER_ALLOWED_SOURCE_IPS || "").split(",").map(x => x.trim()).filter(Boolean);
    const ip = request.headers.get("cf-connecting-ip");
    if (!ip || !allowed.includes(ip)) return reply(403);
    if (!env.OPOINT_STAGING?.fetch) return reply(503);
    const signature = request.headers.get("x-interswitch-signature") || "";
    if (!/^[0-9a-f]{128}$/i.test(signature)) return reply(401);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(415);
    try {
      const raw = await readBounded(request);
      if (raw === null) return reply(413);
      const response = await env.OPOINT_STAGING.fetch(new Request("https://opoint-staging.internal"+PATH, {
        method:"POST",headers:{"content-type":"application/json","x-interswitch-signature":signature},body:raw
      }));
      return reply([200,400,401,404,405,409,413,415,503].includes(response.status)?response.status:503);
    } catch { return reply(503); }
  }
};
