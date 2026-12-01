# Opoint

**Business operations, retail and financial services — by Otya.**

Opoint is the business product in the Otya ecosystem. It brings retail operations, inventory, cash management, mobile-money agency workflows, bill payments, staff operations and financial reporting into one secure application.

Opoint is a product within the Otya ecosystem. Otya Holdings Limited is the intended parent entity; do not present it as incorporated until registration is complete. Otya is the ecosystem brand; Opoint is the business application.

## Brand identity

See [Opoint brand usage](docs/BRANDING.md) for the approved Otya master artwork, Opoint product icon, palette and naming rules.

## Ecosystem architecture

Opoint follows the [canonical Otya architecture index](https://github.com/OtyaHQ/OEnd/blob/main/docs/architecture/README.md) for shared identity integration, the single public API gateway, browser BFF rules and platform operations. Opoint remains the authority for company membership, branch permissions, retail, inventory and financial records; these are not moved into OEnd or a shared database.

## Product principles

- Financial correctness before convenience.
- Server-authoritative balances and transaction states.
- Every financial action is authenticated, authorised, idempotent and auditable.
- Provider timeouts remain unresolved until a trusted status check or callback resolves them.
- Shop cash, customer collections and provider float are separate records.
- Business data is company-scoped and never shared with Omy Play.
- The Android and OWeb browser clients remain useful on unstable networks, but offline drafts are not treated as settled financial transactions.
- Configuration is managed by secure backend controls; native capabilities and security fixes still require an app update.

## Product scope

- Retail POS, products, stock, suppliers, purchases, sales, receipts, returns and refunds.
- Business branches, staff, permissions, shift handover and approvals.
- Cashbook, cash drawer, provider float, commissions and reconciliation.
- Mobile-money agency flows for supported providers.
- Airtime, data and bill-payment workflows.
- Payment provider integrations and verified webhook processing.
- Financial journal, audit history, reporting and export.
- Notifications, real-time operational updates and incident alerts.

Provider integrations are independent and must not be conflated: Quickteller Business and InterSwitch Marketplace Routing are separate products. MTN MoMo, Airtel Money and EFRIS also require their own credentials, contracts, environment configuration and approval.

**Operating standard:** [Agency, retail, tills, provider integrations, reconciliation and controls](docs/AGENCY_RETAIL_PROVIDER_OPERATING_MODEL.md).

**Implementation gaps:** [Product gap register, release blockers and delivery roadmap](docs/PRODUCT_GAP_REGISTER_AND_IMPLEMENTATION_ROADMAP.md).

## One Opoint platform: Android and OWeb

Opoint is one business platform with two primary clients:

- **Opoint Android** — the Android application for owners and staff.
- **OWeb** — the browser client for the same Opoint platform.

Both clients use the same versioned Opoint API, Otya ID person identity, Opoint company memberships, branch permissions, business rules and financial records. OWeb does not own a second Opoint database and must never implement its own copy of financial logic. Both clients remain clients; the Opoint API is authoritative.

OWeb is also the official public website and web portal for the wider Otya ecosystem. The public Otya pages, Opoint browser workspace, developer resources and protected Otya owner-console area may share the OWeb codebase/design system, but they are separate audience and authorization boundaries. A public website visitor or Opoint company administrator does not thereby become an Otya platform operator.

## Application entry points

- Official Otya website and web portal (OWeb): https://otya.site
- Opoint browser client (OWeb): https://opoint.otya.site
- Shared Opoint API gateway: https://api.otya.site/v1/opoint

A person may have an Otya ID without having access to an Opoint company. OID authenticates the person; Opoint separately checks active company membership, branch access, role and financial permissions. Do not place Cloudflare Access in front of the normal staff portal because customer-company staff are not members of the Otya Cloudflare account.

The Otya owner's Cloudflare account supports the Otya public website and protected owner-operated management functions. It is not a shared hosting account for Opoint customers. Customer deployments must use the customer's infrastructure and credentials. Cloudflare account tokens must stay server-side in the owner console integration; they must never be sent to Android/browser clients or stored in public OWeb configuration.

Omy Play remains a separate public consumer product but uses the same OID person account. Media-player display, artist and creator names are profile data, not a second login. Public Omy registration does not grant OPoint company membership.

## Technology ownership

| Capability | Primary owner |
|---|---|
| API and business rules | Cloudflare Workers |
| Financial and business records | Opoint Cloudflare D1 |
| Private documents and receipts | Opoint Cloudflare R2 |
| Background event delivery | Cloudflare Queues |
| Authenticated live sessions | Cloudflare Durable Objects / WebSockets |
| Push delivery and mobile integrity | Opoint's dedicated Firebase project |
| Transactional email | Resend through Otya ID / approved Opoint services |
| Source control and release gates | OtyaHQ GitHub organization |

Firebase is a supporting mobile platform, not the financial ledger. Firestore and Firebase Storage are not required for the initial Opoint financial backend.

## Identity and security

Otya ID provides shared account identity, verified-email sign-in and authenticator-based two-step verification. Opoint owns company membership, branch scope, role permissions and financial authorisation. Telegram is an outbound Otya communications channel for operational notifications, announcements and events only; it is not used for account linking, identity, sign-in or OTP delivery. Never send, collect or log mobile-money PINs or transaction OTPs through Telegram.

Never commit API tokens, service-account keys, provider credentials, signing keys, PINs or production data. Keep secrets in Cloudflare Secrets Store. Do not expose raw provider payloads or sensitive customer references in logs.

## Communications identity

**Otya** is the shared sender identity for Opoint transactional emails and approved ecosystem notices. Staff invitations and membership lifecycle notices are delivered through OID/Resend; Opoint never receives or embeds the Resend API key.

Phone SMS verification is **Opoint-only**. An authenticated person must have an active Opoint company membership before the Opoint API forwards a phone-verification request to OID through the private service binding. The flow uses the `A1234` verification code and EgoSMS as transport only. It does not enable phone login, phone password recovery or marketing SMS. Omy Play does not use this SMS capability.

Public product routes are `/v1/opoint/account/phone/request` and `/v1/opoint/account/phone/verify`; the OID phone routes are private service-binding routes only. The rollout remains disabled until dedicated service-secret bindings, the OID migration, provider sender approval and controlled staging acceptance are complete.

See the [Otya Standard](https://github.com/OtyaHQ/OEnd/blob/main/docs/architecture/COMMUNICATIONS_STANDARD.md).

## Financial safety rules

- Store UGX values as integer whole-shilling amounts. Do not use floating-point arithmetic for money.
- Post balanced double-entry journal records atomically with the financial state change.
- Never edit posted journal entries; correct them through controlled reversals.
- Require an idempotency key for every money-moving request and provider event.
- Verify webhook signatures before processing and de-duplicate by provider event ID.
- A timeout is not a failure. Keep the state pending/unknown and query the provider before retrying.
- A notification is never proof of payment completion. The app fetches the authoritative state from Opoint.
- Apply company and branch scope on the server on every tenant-owned query.
- Keep sandbox and production credentials, URLs, queues and provider configurations separate.

## Development status

Opoint and OWeb are one product experience; the Android and browser clients are developed against the same domain and API contracts. OWeb's public Otya portal and owner console are separate web areas, not customer business modules.

This repository is being rebuilt as a clean company-owned product foundation. Existing code and resources are treated as migration references, not proof of production readiness.

No live customer money movement is authorised by this repository. Use synthetic records and provider sandboxes until the financial, security, provider and reconciliation release gates pass.

## Repository layout

- `cloudflare-api/` — existing API code under audit and rebuild.
- `apps/client/` — one Flutter project for Android and Web.
- `docs/` — architecture, provider contracts, security and operational runbooks.
- `foundation/` — clean schema and migration baseline, developed separately from legacy migrations.

## Engineering release gates

A release must pass schema/migration validation, API and authorization tests, financial invariant tests, provider sandbox scenarios, webhook replay and signature tests, failure/retry tests, Flutter Android/Web analysis and build checks, dependency/security scans, backup/restore evidence and a reviewed deployment plan.

See [Architecture](docs/ARCHITECTURE.md), [Firebase setup](docs/FIREBASE_SETUP.md) and [Security](SECURITY.md).
