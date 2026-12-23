// The deployed Atlas web Worker has one front door: OID workspace and its BFF.
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** @param {URL} url @param {string} method @param {boolean} development */
export function atlasEntryPolicy(url, method, development) {
  const path = url.pathname;
  const read = method === "GET" || method === "HEAD";
  if (path === "/otya-app-icon.webp" || path === "/otya-master-icon.png") {
    return { kind: read ? "workspace" : "deny-method" };
  }
  if (path === "/workspace" || path.startsWith("/workspace/") ||
      path === "/api/otyapoint" || path.startsWith("/api/otyapoint/")) {
    return { kind: "workspace" };
  }
  // Never select the legacy identity boundary in a deployed build, even for a
  // request carrying a localhost-looking hostname. Local development only.
  if (development && LOOPBACK.has(url.hostname)) return { kind: "legacy-local" };
  if (path === "/" || path === "/login" || path === "/login/") {
    if (!read) return { kind: "deny-method" };
    return { kind: "redirect", target: path === "/" ? "/workspace" : "/workspace/sign-in" };
  }
  if (path === "/robots.txt" && read) return { kind: "robots" };
  return { kind: "not-found" };
}

/** @param {Headers} headers */
export function privateAtlasHeaders(headers) {
  headers.set("cache-control", "private, no-store, max-age=0");
  headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "no-referrer");
}
