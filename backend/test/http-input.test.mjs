import test from "node:test";
import assert from "node:assert/strict";
import { readJsonObject } from "../src/http-input.mjs";

function requestFrom(body, headers = {}) {
  return new Request("https://opoint.test/input", {
    method: "POST",
    headers,
    body,
  });
}

test("bounded JSON reader accepts a valid object within the byte limit", async () => {
  const request = requestFrom(JSON.stringify({ name: "Opoint", amount: 2500 }));
  assert.equal(request.headers.get("content-length"), null);
  assert.deepEqual(await readJsonObject(request, 1024), {
    value: { name: "Opoint", amount: 2500 },
  });
});

test("bounded JSON reader cancels an oversized stream without Content-Length", async () => {
  let producedChunks = 0;
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) {
      producedChunks += 1;
      controller.enqueue(new Uint8Array(1024).fill(0x61));
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request("https://opoint.test/input", {
    method: "POST",
    body: stream,
    duplex: "half",
  });

  assert.equal(request.headers.get("content-length"), null);
  const result = await readJsonObject(request, 2048);
  assert.deepEqual(result, { error: "request_too_large", status: 413 });
  assert.equal(cancelled, true);
  assert.ok(producedChunks <= 4, "reader must stop pulling once the configured byte limit is exceeded");
});

test("declared oversized body is rejected before the request stream is read", async () => {
  let pulled = false;
  const stream = new ReadableStream({
    pull() {
      pulled = true;
    },
    // Prevent the stream's own eager buffering from being mistaken for
    // consumption by readJsonObject.
  }, { highWaterMark: 0 });
  const request = new Request("https://opoint.test/input", {
    method: "POST",
    headers: { "content-length": "4096" },
    body: stream,
    duplex: "half",
  });

  assert.deepEqual(await readJsonObject(request, 1024), {
    error: "request_too_large",
    status: 413,
  });
  assert.equal(pulled, false);
});

test("bounded JSON reader rejects malformed Content-Length values", async () => {
  const request = requestFrom("{}", { "content-length": "unknown" });
  assert.deepEqual(await readJsonObject(request, 1024), {
    error: "invalid_content_length",
    status: 400,
  });
});

test("bounded JSON reader rejects invalid UTF-8, malformed JSON and non-object JSON", async () => {
  const invalidUtf8 = new Request("https://opoint.test/input", {
    method: "POST",
    body: new Uint8Array([0xff, 0xfe]),
  });
  assert.deepEqual(await readJsonObject(invalidUtf8), {
    error: "invalid_json",
    status: 400,
  });

  const malformed = requestFrom("{not-json");
  assert.deepEqual(await readJsonObject(malformed), {
    error: "invalid_json",
    status: 400,
  });

  const array = requestFrom("[]");
  assert.deepEqual(await readJsonObject(array), {
    error: "invalid_json_object",
    status: 400,
  });
});



test("understated Content-Length cannot bypass the actual byte limit", async () => {
  const request = requestFrom(JSON.stringify({ name: "Opoint" }), {
    "content-length": "2",
  });
  assert.deepEqual(await readJsonObject(request, 8), {
    error: "request_too_large", status: 413,
  });
});

test("a valid JSON object at the exact byte limit is accepted", async () => {
  const body = JSON.stringify({ name: "Opoint" });
  assert.deepEqual(await readJsonObject(requestFrom(body), new TextEncoder().encode(body).length), {
    value: { name: "Opoint" },
  });
});

test("oversized body rejection does not wait for an unresolved cancellation", async () => {
  let cancelled = false;
  let completeCancel;
  const cancellation = new Promise(resolve => { completeCancel = resolve; });
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(2048)); },
    cancel() { cancelled = true; return cancellation; },
  });
  const request = new Request("https://opoint.test/input", { method: "POST", body: stream, duplex: "half" });
  let timeout;
  try {
    const result = await Promise.race([
      readJsonObject(request, 1024),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("rejection was blocked by cancellation")), 500); }),
    ]);
    assert.deepEqual(result, { error: "request_too_large", status: 413 });
    assert.equal(cancelled, true);
  } finally {
    clearTimeout(timeout);
    completeCancel();
  }
});
