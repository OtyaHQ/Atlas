// Uganda Web Checkout v1.1. Server-only collection adapter.
// Never pass request-body data as a stored intent; never post a ledger entry here.
const ENDPOINTS = Object.freeze({
  sandbox: Object.freeze({
    checkout: "https://newwebpay.qa.interswitchng.com/collections/w/pay",
    status: "https://qa.interswitchng.com/collections/api/v1/gettransaction.json",
  }),
  production: Object.freeze({
    checkout: "https://newwebpay.interswitchng.com/collections/w/pay",
    status: "https://webpay.interswitchng.com/collections/api/v1/gettransaction.json",
  }),
});
const PROFILE = "UG_WEB_CHECKOUT_V1_1";
const MAX_BYTES = 65536;
const identifier = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const unknown = reason => ({ state: "UNKNOWN", reason });

function config(env) {
  const environment = env.ENVIRONMENT === "staging" ? "sandbox" :
    env.ENVIRONMENT === "production" ? "production" : null;
  if (!environment) throw new Error("quickteller_environment_invalid");
  const prefix = environment === "sandbox" ? "QUICKTELLER_SANDBOX_" : "QUICKTELLER_PRODUCTION_";
  const get = key => env[prefix + key];
  // Separate approval and activation in each isolated runtime; no fallback.
  if (get("CHECKOUT_ENABLED") !== "true" || get("CONTRACT_PROFILE") !== PROFILE ||
      env.PAYMENT_EXECUTION_ENABLED !== "true" || env.PROVIDER_EXECUTION_ENABLED !== "true")
    throw new Error("quickteller_checkout_disabled");
  const merchantCode = get("MERCHANT_CODE");
  const payItemId = get("PAY_ITEM_ID");
  const factor = get("UGX_AMOUNT_FACTOR");
  if (!identifier(merchantCode) || !identifier(payItemId) || !["1", "100"].includes(factor))
    throw new Error("quickteller_profile_invalid");
  let redirect;
  try { redirect = new URL(get("RETURN_URL")); } catch { throw new Error("quickteller_return_invalid"); }
  if (redirect.protocol !== "https:" || redirect.username || redirect.password ||
      redirect.port || redirect.search || redirect.hash || redirect.pathname === "/" ||
      !(redirect.hostname === "otya.site" || redirect.hostname.endsWith(".otya.site")))
    throw new Error("quickteller_return_invalid");
  return { environment, merchantCode, payItemId, factor: Number(factor), redirect: redirect.href };
}

function bindIntent(profile, intent) {
  // Persist these immutable fields at creation; configuration/merchant rotation
  // must not silently route a historical payment to another merchant or unit.
  if (!intent || intent.provider !== "QUICKTELLER" || intent.operation !== "COLLECTION" ||
      intent.environment !== profile.environment || intent.currency !== "UGX" ||
      intent.merchantCode !== profile.merchantCode || intent.payItemId !== profile.payItemId ||
      intent.amountFactor !== profile.factor || !identifier(intent.reference) ||
      !Number.isSafeInteger(intent.amountUGX) || intent.amountUGX <= 0 ||
      !Number.isSafeInteger(intent.amountUGX * profile.factor))
    throw new Error("quickteller_intent_invalid");
  return String(intent.amountUGX * profile.factor);
}

export function prepareQuicktellerCheckout(env, storedIntent, customerEmail) {
  const profile = config(env);
  const amount = bindIntent(profile, storedIntent);
  if (storedIntent.state !== "PENDING") throw new Error("quickteller_intent_not_pending");
  if (typeof customerEmail !== "string" || customerEmail.length > 254 ||
      !/^[^\s@<>\x00-\x1f\x7f]+@[^\s@<>\x00-\x1f\x7f]+\.[^\s@<>\x00-\x1f\x7f]+$/.test(customerEmail))
    throw new Error("quickteller_customer_email_invalid");
  // Serialize these as escaped form values; never add a secret or card data.
  return { method: "POST", action: ENDPOINTS[profile.environment].checkout, fields: {
    merchant_code: profile.merchantCode, pay_item_id: profile.payItemId,
    txn_ref: storedIntent.reference, amount, currency: "800",
    cust_email: customerEmail, site_redirect_url: profile.redirect,
  }};
}

async function boundedJSON(response) {
  if (!response.ok || response.redirected ||
      response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new Error("response_invalid");
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES))
    throw new Error("response_size");
  if (!response.body) throw new Error("response_missing");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        throw new Error("response_size");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export async function inquireQuicktellerCheckout(env, storedIntent, fetcher = fetch, deadlineMs = 10000) {
  const profile = config(env);
  const amount = bindIntent(profile, storedIntent);
  if (!["PENDING", "UNKNOWN"].includes(storedIntent.state)) return unknown("INTENT_NOT_RECONCILABLE");
  if (!Number.isSafeInteger(deadlineMs) || deadlineMs < 1 || deadlineMs > 15000)
    throw new Error("quickteller_deadline_invalid");
  const url = new URL(ENDPOINTS[profile.environment].status);
  url.search = new URLSearchParams({ merchantcode: profile.merchantCode,
    transactionreference: storedIntent.reference, amount }).toString();
  const controller = new AbortController();
  let timer;
  try {
    const result = await Promise.race([
      (async () => boundedJSON(await fetcher(url.toString(), { method: "GET", redirect: "error",
        cache: "no-store", headers: { accept: "application/json" }, signal: controller.signal })))(),
      new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new Error("deadline")); }, deadlineMs);
      }),
    ]);
    if (!result || typeof result !== "object" || Array.isArray(result) ||
        result.ResponseCode !== "00" || result.MerchantReference !== storedIntent.reference ||
        ![String(Number(amount)), Number(amount)].includes(result.Amount) ||
        typeof result.PaymentReference !== "string" ||
        !/^[A-Za-z0-9_|.:-]{1,256}$/.test(result.PaymentReference))
      return unknown("UNCONFIRMED_PROVIDER_RESPONSE");
    // The documented v1.1 response can omit merchant and currency; request
    // scoping is necessary but not sufficient for final financial posting.
    if ((Object.hasOwn(result, "MerchantCode") && result.MerchantCode !== profile.merchantCode) ||
        (Object.hasOwn(result, "Currency") && !["800", 800, "UGX"].includes(result.Currency)))
      return unknown("PROVIDER_SCOPE_MISMATCH");
    return { state: "APPROVED_EVIDENCE", reference: storedIntent.reference,
      providerReference: result.PaymentReference, amountUGX: storedIntent.amountUGX,
      environment: profile.environment };
  } catch {
    return unknown("PROVIDER_UNAVAILABLE_OR_INVALID");
  } finally { clearTimeout(timer); controller.abort(); }
}
