import { getOtyaSession, jsonResponse } from "@/lib/server/otya-runtime";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const result = await getOtyaSession(request);
  if ("error" in result) return jsonResponse({ error: result.error }, result.status, result.cookieHeaders);
  if (!result.authenticated) return jsonResponse({ error: "Sign in required" }, 401, result.cookieHeaders);
  const { identity, memberships, cookieHeaders } = result.session;
  if (!identity.emailVerified || !memberships.some(member =>
    member.status === "ACTIVE" && ["ACTIVE", "SETUP"].includes(String(member.company_status)))) {
    return jsonResponse({ error: "Staff access required" }, 403, cookieHeaders);
  }
  try {
    // Only the public fixed catalogue, without staff tokens, identifiers or input.
    const upstream = await fetch("https://api.otya.site/v1/support/topics", {
      headers: { accept: "application/json" }, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok || !upstream.headers.get("content-type")?.includes("application/json")) throw new Error();
    const reader = upstream.body?.getReader();
    if (!reader) throw new Error();
    const decoder = new TextDecoder();
    let body = "", size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 32768) { await reader.cancel(); throw new Error(); }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    } finally { reader.releaseLock(); }
    const data = JSON.parse(body);
    if (data.schemaVersion !== 1 || data.mode !== "approved_guidance" || !Array.isArray(data.topics) ||
        !data.topics.length || data.topics.length > 20) throw new Error();
    const topics = data.topics.map((topic: unknown) => {
      const item = topic as Record<string, unknown>;
      if (!item || typeof item.id !== "string" || typeof item.title !== "string" ||
          typeof item.answer !== "string" || item.id.length > 64 || item.title.length > 100 || item.answer.length > 1000) throw new Error();
      return { id: item.id, title: item.title, answer: item.answer };
    });
    return jsonResponse({ mode: "approved_guidance", topics }, 200, cookieHeaders);
  } catch {
    return jsonResponse({ error: "Support guidance unavailable" }, 503, cookieHeaders);
  }
}
