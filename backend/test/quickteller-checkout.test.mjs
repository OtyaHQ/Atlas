import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareQuicktellerCheckout, inquireQuicktellerCheckout } from "../src/quickteller-checkout.mjs";

function fixture(environment = "sandbox", factor = 1) {
  const prefix = environment === "sandbox" ? "QUICKTELLER_SANDBOX_" : "QUICKTELLER_PRODUCTION_";
  const env = { ENVIRONMENT: environment === "sandbox" ? "staging" : "production",
    PAYMENT_EXECUTION_ENABLED: "true", PROVIDER_EXECUTION_ENABLED: "true" };
  for (const [key, value] of Object.entries({ CHECKOUT_ENABLED: "true", CONTRACT_PROFILE: "UG_WEB_CHECKOUT_V1_1",
    MERCHANT_CODE: "synthetic_merchant", PAY_ITEM_ID: "synthetic_item", UGX_AMOUNT_FACTOR: String(factor),
    RETURN_URL: "https://example.otya.site/payment-return" })) env[prefix + key] = value;
  const intent = { environment, provider: "QUICKTELLER", operation: "COLLECTION",
    currency: "UGX", merchantCode: "synthetic_merchant", payItemId: "synthetic_item", amountFactor: factor,
    amountUGX: 1234, reference: "synthetic_ref", state: "PENDING" };
  return { env, intent, prefix };
}
const response = (overrides = {}) => new Response(JSON.stringify({
  ResponseCode: "00", Amount: 1234, MerchantReference: "synthetic_ref",
  PaymentReference: "synthetic|provider|123", CardNumber: "never-return-this", ...overrides,
}), { headers: { "content-type": "application/json" } });
for (const environment of ["sandbox", "production"]) {
  test(environment + " checkout and status use separate official hosts", async () => {
    const { env, intent } = fixture(environment);
    const checkout = prepareQuicktellerCheckout(env, intent, "test@example.test");
    assert.equal(new URL(checkout.action).hostname, environment === "sandbox" ?
      "newwebpay.qa.interswitchng.com" : "newwebpay.interswitchng.com");
    assert.deepEqual(checkout.fields, { merchant_code: intent.merchantCode, pay_item_id: intent.payItemId,
      txn_ref: intent.reference, amount: "1234", currency: "800", cust_email: "test@example.test",
      site_redirect_url: "https://example.otya.site/payment-return" });
    const evidence = await inquireQuicktellerCheckout(env, intent, async (raw, options) => {
      const url = new URL(raw);
      assert.equal(url.hostname, environment === "sandbox" ? "qa.interswitchng.com" : "webpay.interswitchng.com");
      assert.equal(url.pathname, "/collections/api/v1/gettransaction.json");
      assert.equal(url.searchParams.get("merchantcode"), intent.merchantCode);
      assert.equal(url.searchParams.get("amount"), "1234");
      assert.equal(url.searchParams.get("transactionreference"), intent.reference);
      assert.equal(options.redirect, "error");
      return response();
    });
    assert.deepEqual(evidence, { state: "APPROVED_EVIDENCE", reference: intent.reference,
      providerReference: "synthetic|provider|123", amountUGX: 1234, environment });
  });
}
test("disabled, mixed environments, invalid contracts and redirects fail closed", () => {
  const { env, intent, prefix } = fixture("production");
  for (const override of [{ ENVIRONMENT: "staging" }, { PAYMENT_EXECUTION_ENABLED: "false" },
    { PROVIDER_EXECUTION_ENABLED: "false" }, { [prefix + "CHECKOUT_ENABLED"]: "false" },
    { [prefix + "CONTRACT_PROFILE"]: "" }, { [prefix + "MERCHANT_CODE"]: "" },
    { [prefix + "UGX_AMOUNT_FACTOR"]: "" }, { [prefix + "RETURN_URL"]: "https://otya.site.evil.test/return" },
    { [prefix + "RETURN_URL"]: "https://otya.site/return?redirect=bad" }])
    assert.throws(() => prepareQuicktellerCheckout({ ...env, ...override }, intent, "test@example.test"));
});
test("checkout requires immutable collection intent and integer UGX", () => {
  const { env, intent } = fixture();
  for (const override of [{ currency: "NGN" }, { environment: "production" }, { provider: "OTHER" },
    { operation: "PAYOUT" }, { merchantCode: "other" }, { payItemId: "other" }, { amountFactor: 100 },
    { reference: "bad&amount=0" }, { amountUGX: 0 }, { amountUGX: 1.5 }, { state: "SUCCEEDED" }])
    assert.throws(() => prepareQuicktellerCheckout(env, { ...intent, ...override }, "test@example.test"));
  assert.throws(() => prepareQuicktellerCheckout(env, intent, "bad\n@example.test"));
});
test("explicit contract amount factor and overflow checks", async () => {
  const { env, intent } = fixture("sandbox", 100);
  assert.equal(prepareQuicktellerCheckout(env, intent, "test@example.test").fields.amount, "123400");
  assert.equal((await inquireQuicktellerCheckout(env, intent, async () => response({ Amount: "123400" }))).state, "APPROVED_EVIDENCE");
  assert.throws(() => prepareQuicktellerCheckout(env, { ...intent, amountUGX: Number.MAX_SAFE_INTEGER }, "test@example.test"));
});
test("wrong amount, reference, scope, decline and absent provider reference remain unknown", async () => {
  const { env, intent } = fixture();
  for (const override of [{ Amount: 123 }, { Amount: "01234" }, { Amount: null }, { MerchantReference: "other" },
    { MerchantCode: "other" }, { Currency: "566" }, { ResponseCode: "51" }, { PaymentReference: "" }])
    assert.equal((await inquireQuicktellerCheckout(env, intent, async () => response(override))).state, "UNKNOWN");
});
test("status transport / malformed / oversized / stalled responses remain unknown", async () => {
  const { env, intent } = fixture();
  for (const fetcher of [async () => { throw new Error("secret"); },
    async () => new Response("{}", { status: 503 }),
    async () => new Response("invalid", { headers: { "content-type": "application/json" } }),
    async () => new Response("x".repeat(65537), { headers: { "content-type": "application/json" } }),
    async () => new Response(new ReadableStream({ start() {} }), { headers: { "content-type": "application/json" } }),
    async () => new Promise(() => {})]) {
    assert.deepEqual(await inquireQuicktellerCheckout(env, intent, fetcher, 20),
      { state: "UNKNOWN", reason: "PROVIDER_UNAVAILABLE_OR_INVALID" });
  }
});
test("inquiry never contacts provider on disabled or terminal intent", async () => {
  const { env, intent, prefix } = fixture();
  let requested = false;
  const fetcher = async () => { requested = true; return response(); };
  await assert.rejects(inquireQuicktellerCheckout({ ...env, [prefix + "CHECKOUT_ENABLED"]: "false" }, intent, fetcher));
  assert.equal((await inquireQuicktellerCheckout(env, { ...intent, state: "SUCCEEDED" }, fetcher)).state, "UNKNOWN");
  assert.equal(requested, false);
});
