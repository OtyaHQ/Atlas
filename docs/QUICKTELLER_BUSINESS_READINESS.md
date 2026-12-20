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
