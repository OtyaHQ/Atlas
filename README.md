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
- The Android and browser clients remain useful on unstable networks, but offline drafts are not treated as settled financial transactions.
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

## Application entry points

- **Otya public website and portal:** https://otya.site — served by OWeb's `otya_portal` profile. It includes public Otya project/product information, developer resources and a separate private operator-console entry.
- **Opoint browser workspace:** https://opoint.otya.site — served by OWeb's `opoint_workspace` profile for the current Otya-operated Opoint installation.
- **Opoint Android application:** the Flutter Android client in `apps/client`.
- **Opoint API gateway:** https://api.otya.site/v1/opoint

Opoint is one business-management system with Android and web clients. Both clients use the same Opoint API, company membership, branch authorization, financial rules and system of record. OWeb is the canonical browser client; do not ship a second competing Flutter Web workspace. The OWeb repository also builds the public Otya portal, but the Otya public/developer/operator areas have distinct authentication and authorization boundaries from Opoint customer sessions.

A person may have an Otya ID without having access to a company. OID authenticates the person; Opoint separately checks active company membership, branch access, role and financial permissions. Do not place Cloudflare Access in front of the normal staff portal because customer-company staff are not members of the Otya Cloudflare account.

Omy Play remains a separate public consumer product but uses the same OID person account. Media-player display, artist and creator names are profile data, not a second login. Public Omy registration does not grant OPoint company membership.

## Deployment profiles and hosting

The existing Otya-operated profile currently uses Cloudflare Workers, D1, OEnd/OID and the bindings documented below. Keep that deployment intact.

A separate customer-owned profile is planned for companies that want their own host and database. Opoint will be installed once per customer company, with multiple branches under that company's existing single-company model. A local/offline retail profile is also planned: Opoint API and database run on a customer-controlled local computer or store server; Android and OWeb connect over the store LAN. Otya does not host those customer workloads.

The local profile is not complete yet. It needs the Engine's long-running local service, Opoint database adapter/schema, local identity bootstrap, offline transaction and device-sync behavior, backup/restore and tested installation packages. The current Engine SQLite key/value adapter is not the Opoint financial database. See [local offline retail architecture](docs/LOCAL_OFFLINE_RETAIL_ARCHITECTURE.md).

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

This repository is being rebuilt as a clean company-owned product foundation. Existing code and resources are treated as migration references, not proof of production readiness.

No live customer money movement is authorised by this repository. Use synthetic records and provider sandboxes until the financial, security, provider and reconciliation release gates pass.

## Repository layout

- `cloudflare-api/` — existing API code under audit and rebuild.
- `apps/client/` — Flutter Android application client. OWeb is the canonical browser client and is maintained in the separate OWeb repository.
- `docs/` — architecture, provider contracts, security and operational runbooks.
- `foundation/` — clean schema and migration baseline, developed separately from legacy migrations.

## Engineering release gates

A release must pass schema/migration validation, API and authorization tests, financial invariant tests, provider sandbox scenarios, webhook replay and signature tests, failure/retry tests, Flutter Android/Web analysis and build checks, dependency/security scans, backup/restore evidence and a reviewed deployment plan.

See [Architecture](docs/ARCHITECTURE.md), [Firebase setup](docs/FIREBASE_SETUP.md) and [Security](SECURITY.md).
