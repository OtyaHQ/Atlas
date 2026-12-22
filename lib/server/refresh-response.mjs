/**
 * @typedef {{ kind: "success", accessToken: string, refreshToken?: string } | { kind: "invalid" } | { kind: "transient" }} RefreshResponse
 */

/**
 * Distinguish an unusable refresh credential from a temporary identity-service
 * failure. Temporary failures must not cause the browser session to be erased.
 * @param {Response} response
 * @returns {Promise<RefreshResponse>}
 */
export async function parseRefreshResponse(response) {
  if (response.status === 401) return { kind: "invalid" };
  if (!response.ok) return { kind: "transient" };

  let body;
  try {
    body = await response.json();
  } catch {
    return { kind: "transient" };
  }

  if (!body || typeof body !== "object" || typeof body.access_token !== "string" || body.access_token.trim().length === 0) {
    return { kind: "transient" };
  }

  const refreshToken = typeof body.refresh_token === "string" ? body.refresh_token.trim() : "";
  return { kind: "success", accessToken: body.access_token.trim(), ...(refreshToken ? { refreshToken } : {}) };
}
