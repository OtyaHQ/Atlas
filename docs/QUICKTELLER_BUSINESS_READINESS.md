# Mobile-money and bill-payment provider readiness

## Provider boundary

OtyaPoint treats InterSwitch Marketplace Routing, Quickteller Business, Airtel Money and MTN Mobile Money as distinct provider integrations. Quickteller Business is not an alias for InterSwitch Marketplace Routing; credentials, account types, token flows, biller catalogues and request contracts must never be mixed between them.

## Public status

- Provider integrations are not approved for live money movement.
- Any sandbox-only diagnostic is separate from payment initiation.
- No provider transaction should be represented as successful without verified provider evidence.
- Unknown outcomes remain pending until independently reconciled.
- Refunds, payouts, wallet-balance access and live settlement must not be inferred from a read-only sandbox capability.

## Required controls before activation

- Confirm the current merchant onboarding and legal-entity requirements directly with the provider.
- Use the correct provider product and account profile.
- Store credentials in a private server-side secret manager with least-privilege scope.
- Verify callback signatures and provider status transitions.
- Use idempotency keys for retryable operations.
- Handle duplicate callbacks, timeouts, unknown states and reversals.
- Reconcile provider, cash, float, commissions and ledger totals.
- Complete compliance and operational acceptance before enabling customer-facing writes.

## Credential custody

This public repository must not contain provider tokens, client secrets, merchant identifiers, account metadata or secret-store configuration. Detailed provider onboarding and credential-custody records belong in private Otya operations records.

A successful sandbox token request is not approval for production money movement.

## Webhook monitoring: private staging acceptance only

[Provider webhook contract](https://docs.interswitchgroup.com/docs/webhooks) specifies raw JSON HMAC-SHA512 with a hex signature in the X-Interswitch-Signature header. Authenticate before parsing; keep payloads bounded; acknowledge an accepted, durably recorded notification with an empty HTTP 200. Do not treat a completed event as successful settlement.

The private OPoint staging entrypoint has a disabled-by-default evidence receiver at `/v1/webhooks/quickteller`. It can be enabled only for synthetic staging tests using an independent staging signing secret and the isolated existing inbox, while payment and provider execution remain disabled. It records a hash of the documented event identity (reference, action, event time), a raw-payload digest, event type and receipt state; no raw customer/payment payload or provider credential is stored. Exact retries are idempotent; conflicting bytes for the same action identity require investigation. No journal posting, provider requests, payout, email, financial state or production routes are enabled.

Activate live notification ingress separately only after the merchant's country/currency, event schemas, signature format, retry and IP policies, settlement/status inquiry and provider sandbox acceptance are verified. The documented event set covers transaction, invoice, link and subscription notifications; payout notifications need an explicit confirmed contract. Source IP restrictions are defense in depth, not a replacement for signature verification. Do not enable public staging routes or share production secrets with staging. Use a narrowly scoped production secret binding and a reviewed ingress route only after secrets are securely provisioned, traffic/rate limits and replay/retention policy are reviewed, and a status reconciliation process is implemented.

## Otya Uganda merchant onboarding and private acceptance

Use the official [Interswitch Uganda product catalogue](https://interswitchgroup.com/ug/products/) and [Quickteller Business integration guide](https://docs.interswitchgroup.com/docs/getting-integration-credentials). The general gateway documentation is not evidence that any particular Uganda merchant is entitled to UGX collections, mobile-money channels, agency operations or payouts. Confirm the merchant's legal entity, country, allowed currencies, country-specific sandbox and live endpoints, settlement account, approved channels, amount units, status inquiry schema, callback scope and reconciliation reports in writing before live code is enabled.

1. Sign in to the provider's merchant dashboard using the authorized business account; complete required corporate and settlement verification privately.
2. In Developer Tools, identify the four sandbox-only values: Merchant Code, Pay Item ID (Payable Code), Client ID and Secret Key. Store these in private secret bindings named `QUICKTELLER_MERCHANT_CODE`, `QUICKTELLER_PAY_ITEM_ID`, `QUICKTELLER_CLIENT_ID` and `QUICKTELLER_CLIENT_SECRET`. Never paste values in an issue, repository, chat or browser client. Never use live credentials on the sandbox host.
3. As the authorized OPoint owner, run the existing `POST /api/integrations/quickteller/sandbox-auth` diagnostic against the approved sandbox. Its output reports configuration presence and OAuth outcome only; it does not prove payment acceptance.
4. Verify the signed event receiver in the isolated staging environment using synthetic callbacks first. The dedicated ingress has no public route or enabled flag by default; use its exact configured staging URL only after authorized routing, separate signing-secret provisioning and test scope are reviewed. Keep `QUICKTELLER_INGRESS_ENABLED` and `QUICKTELLER_WEBHOOK_MONITORING_ENABLED` false outside accepted testing.
5. Obtain a provider-issued synthetic transaction reference and exact amount, check read-only status and match the merchant, currency and provider reference independently. A successful code plus amount match is only a sandbox diagnostic, never settlement evidence or authorization to post a ledger entry.
6. Review authenticated provider inquiry, duplicate/out-of-order events, unknown outcomes, settlement and reconciliation before adding any payment-initiation, refund or payout adapter. Keep collection, agency and disbursement entitlements isolated, and ledger posting under OPoint's existing idempotency and authorization rules.

The client bounds each token/status request through body consumption and caps provider JSON responses to 64 KiB; oversized, malformed and stalled responses fail closed. This change does not enable a new route, call a real provider, or provision any credential.

## Uganda hosted checkout adapter (sandbox and production)

The private backend's `src/quickteller-checkout.mjs` implements the provider's
[Web Checkout v1.1](https://docs.interswitchgroup.com/v1.1/docs/web-checkout)
hosted collection form and server-side status inquiry. It uses the documented
Uganda currency code 800 and different fixed hosts for each environment. It
does not send card data to Otya, need an OAuth token for this specific documented
flow, or fall back to the other environment. Direct-card APIs, agency bill
payments, refunds and payouts are different contracts and remain unsupported
by this adapter.

Use only from an authorized server-side payment orchestration service with an
immutable persisted collection intent. Do not expose the functions as an
unrestricted HTTP endpoint. The intent must contain the environment, provider
QUICKTELLER, operation COLLECTION, UGX currency, merchant and pay item binding,
provider-approved amount factor, globally unique server-generated reference,
positive integer UGX amount and state. The checkout returns form fields only;
render using an escaped POST form and do not accept client edits as evidence.
The independent status request must match the stored reference and encoded
amount. The documented response may omit currency/merchant, so inquiry evidence
is not posting authorization. Confirm those bindings and settlement reports
through merchant-specific acceptance and reconcile exactly once under the
existing ledger rules. Never fulfill from a redirect or webhook alone.

The private runtime selects sandbox only for staging and production only for
production. Both global execution controls and the corresponding profile gate
must be explicitly enabled. No deployment or environment variables are changed
by this source addition. Private configuration names (no real values here):

| Setting suffix | Meaning |
| --- | --- |
| CHECKOUT_ENABLED | Explicit activation; absent means disabled |
| CONTRACT_PROFILE | UG_WEB_CHECKOUT_V1_1 after approved provider contract |
| MERCHANT_CODE | Environment-specific merchant code |
| PAY_ITEM_ID | Environment-specific payable identifier |
| UGX_AMOUNT_FACTOR | 1 or 100, only after written provider confirmation |
| RETURN_URL | Server-configured HTTPS Otya return route; no query or fragment |

Prefix each setting with QUICKTELLER_SANDBOX_ or QUICKTELLER_PRODUCTION_.
The existing sandbox OAuth diagnostic uses a separate profile: do not re-use
its generic bindings as a production fallback. Factor 1 and factor 100 are
supported encodings, not claims that either is correct for this account.
Before runtime integration, add a private authenticated intent creation route,
durable unique reference/amount/merchant binding, callback routing, verification
and idempotent ledger posting, and replay/settlement checks. Define the exact
approved return URL only after that route exists. Confirm callback contracts
and live entitlements with the merchant dashboard/provider. Run synthetic
sandbox acceptance before a reviewed, separately authorized live acceptance
test; never use real money as an automated CI test.

The adapter returns only APPROVED_EVIDENCE or UNKNOWN for provider enquiries;
it never posts a payment or exposes raw provider response data. It bounds
response data and time, rejects redirects, and fails closed for uncertain
responses. Unit tests inject synthetic responses; they do not contact the
provider. Removing the feature gate stops checkout, and reconciliation of
previously issued references must be managed via an approved operational path
during any rollback.
