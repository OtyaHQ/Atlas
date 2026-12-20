/**
 * Shared bounded JSON reader for the private Opoint Worker.
 *
 * Enforces the configured byte limit while consuming the request stream.
 * Content-Length is an early-rejection hint only; it is never trusted as the
 * sole size control because streamed requests may omit it.
 * @param {Request} request
 * @param {number} maxBytes
 * @returns {Promise<{value: Record<string, unknown>} | {error: string, status: number}>}
 */
export async function readJsonObject(request, maxBytes = 16_384) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError("maxBytes must be a positive safe integer");
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    if (!/^[0-9]+$/.test(declaredLength)) {
      return { error: "invalid_content_length", status: 400 };
    }
    const declaredBytes = Number(declaredLength);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes > maxBytes) {
      return { error: "request_too_large", status: 413 };
    }
  }

  if (!request.body) return { error: "invalid_json", status: 400 };

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // The body is already being rejected; cancellation failure does not
          // change the response or permit the body to be parsed.
        }
        return { error: "request_too_large", status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancellation failures while failing closed.
    }
    return { error: "invalid_request_body", status: 400 };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let decoded;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { error: "invalid_json", status: 400 };
  }

  try {
    const value = JSON.parse(decoded);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { error: "invalid_json_object", status: 400 };
    }
    return { value };
  } catch {
    return { error: "invalid_json", status: 400 };
  }
}
