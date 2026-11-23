# Opoint self-service company onboarding

## Phase 1: first-company setup

The Opoint dashboard uses the existing OTYA identity session. It does not create a second user identity or use a separate authentication provider.

A first-time user follows this flow:

1. Sign in with their OTYA Account.
2. Verify the account email. Both the dashboard proxy and the Opoint API enforce this requirement.
3. Enter a company or trading name, optional legal name and owner name, and the first branch name.
4. Submit through the same-origin dashboard API. The browser supplies an idempotency key; the API validates it and forwards it to Opoint.
5. Opoint creates the company in `SETUP` state, an active `OWNER` membership for the verified OTYA subject, the first branch, a main inventory location, baseline ledger accounts, a cash drawer, an audit event and the idempotency record in one D1 batch.
6. The dashboard reloads the OTYA session and opens the new company workspace. The owner can complete setup and invite staff.

Existing staff continue to join through a one-time invitation sent by an existing company owner or administrator. Invitation acceptance still requires a verified OTYA email and the company must activate the resulting membership.

## Current rollout boundary

The current bootstrap defaults are Uganda (`UG`), UGX and `Africa/Kampala`. The dashboard discloses this. Do not advertise country-neutral onboarding until country, currency, tax, legal-entity and timezone configuration are implemented and verified.

The company is created as `SETUP`, not as a fully approved regulated business. Existing Opoint capability flags keep provider execution and payments disabled until the relevant security, provider and compliance release gates are satisfied.

## Phase 2: enterprise KYB and provisioning

Extend the same Opoint in-house workflow; do not add a parallel login provider or duplicate tenant store.

Recommended state model:

- `DRAFT`: company profile started; no operating privileges.
- `EMAIL_VERIFIED`: OTYA identity and email verified.
- `PROFILE_COMPLETED`: registered name, country, address, business type and beneficial-owner declarations collected.
- `DOCUMENTS_SUBMITTED`: incorporation and licensing documents uploaded to a private R2 bucket using short-lived upload grants.
- `REVIEW_REQUIRED`: risk/compliance checks pending; all sensitive capabilities remain disabled.
- `APPROVED`: an authorized reviewer approves the legal entity and permitted capabilities.
- `ACTIVE`: approved capabilities are provisioned and audited.
- `REJECTED` / `SUSPENDED`: access and external execution remain blocked with reason codes and an appeal/review trail.

Build an owner onboarding checklist, resumable drafts, upload validation, duplicate-entity checks, a reviewer queue, audit history, status notifications, data-retention controls and a per-capability entitlement matrix. Use OID for identity and MFA, Opoint D1 for company and membership records, R2 for private documents, OEnd/Resend for transactional email, and the existing notification outbox. Avoid collecting identity documents until the privacy, access, retention and jurisdictional requirements have been approved.

## Security invariants

- Never trust a UI-only email-verification check; enforce it again in the Opoint API.
- Derive the owner identity from the verified OID bearer token, never from a request body.
- Restrict creation to same-origin dashboard requests and bounded JSON payloads at the proxy.
- Require a stable idempotency key and bind it to the authenticated OTYA subject and a canonical request fingerprint.
- Create the company, owner membership, branch, defaults, audit event and idempotency record atomically.
- Never activate payments, money movement, provider execution or regulated capabilities from the onboarding form.
- Notify the owner of state changes without putting sensitive documents or tokens into email or Telegram.
