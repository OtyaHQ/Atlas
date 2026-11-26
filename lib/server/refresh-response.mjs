/**
 * @typedef {{ kind: "success", accessToken: string } | { kind: "invalid" } | { kind: "transient" }} RefreshResponse
 */

/**
 * Distinguish an unusable refresh credential from a temporary identity-service
 * failure. Temporary failures must not cause the browser session to be erased.
 * @param {Response} response
 * @returns {Promise<RefreshResponse>}
 */
export async function parseRefreshResponse(response) {
  if ([408, 425, 429].includes(response.status) || response.status >= 500) {
    return { kind: "transient" };
  }

  if (!response.ok) {
    return { kind: "invalid" };
  }

  let body;
  try {
    body = await response.json();
  } catch {
    return { kind: "transient" };
  }

  if (!body || typeof body !== "object" || typeof body.access_token !== "string" || body.access_token.length === 0) {
    return { kind: "transient" };
  }

  return { kind: "success", accessToken: body.access_token };
}
