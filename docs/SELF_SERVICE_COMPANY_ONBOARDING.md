# Opoint private company provisioning

## Installation boundary

This Opoint installation is private internal software for one Otya company. It is not a multi-tenant SaaS product, does not onboard unrelated companies, and must not offer self-service company creation to the public.

The production database is protected by a database-level unique index named `companies_single_company_guard`. The API also rejects a second company-creation request after the first company has been provisioned. The API checks for an idempotency replay before rejecting a new company, so a safe retry of the original successful request remains idempotent.

## First-time owner provisioning

Otya is an existing, private single-company installation. Neither browser workspace offers company creation. Both browser creation endpoints return 410; employees sign in with OID and accept an administrator-issued invitation if they do not already have an active membership. The backend bootstrap capability is retained solely for explicitly authorized recovery or isolated installation rehearsal, never routine onboarding. The existing company, memberships and governance records are preserved.

Before first-owner provisioning is enabled, an operator must verify the founder's exact OID `user_id` from a trusted OID account record and provision that value as the Cloudflare Secrets Store binding `OTYAPOINT_BOOTSTRAP_OWNER_ID` on the canonical `opoint` Worker. Never accept an email, role, user ID or owner flag from the browser as proof of authority. The backend compares the OID-verified `user_id` with this server-side allowlist and fails closed when the binding is absent or does not match. The secret value is not committed to GitHub, embedded in the dashboard or passed to the browser. Do not infer this identity from a GitHub account.

The first successful operation creates the company in `SETUP` status, its owner membership, primary branch, main stock location, baseline ledger accounts, cash drawer, audit event and idempotency record in one D1 batch. The backend derives the owner subject and email only from the verified OID response. The owner must complete legal, policy and operating setup before the company is activated.

Keep `OTYAPOINT_BOOTSTRAP_OWNER_ID` bound after the first successful bootstrap so a retry with the original OID identity and idempotency key can safely replay its recorded result. The API and the database-level `companies_single_company_guard` reject every new company-creation request after the first company exists. The binding is an identity allowlist, not a session credential; protect it in Cloudflare Secrets Store and never expose its value. Any future ownership transfer or recovery must use a separately controlled operational procedure, not routine company creation. Do not create a second company to test onboarding, demos or staging. Use isolated test resources for those tests.

## Staff onboarding

Only real Otya employees, approved contractors or other authorised internal workers may be invited. An invitation is email-bound, short-lived and one-use. The invitee must sign in using Otya ID with the same verified email address. Acceptance creates a pending membership; an Owner/Admin must explicitly activate the membership.

Keep these distinct:
- Otya ID identity and company membership role;
- employment type and employment status;
- department, job position and reporting relationship;
- branch assignment;
- work-area assignment and duty role;
- provider-specific operator approval and permissions.

A job title or department does not automatically grant administrator access. Retail access must not grant Mobile Money access, and provider operator permissions require their own approval gates.

## Company configuration and operating gates

The current company defaults are Uganda (`UG`), UGX and `Africa/Kampala`. Do not advertise country-neutral company provisioning. The company remains in `SETUP` until the owner has confirmed the legal entity, required registrations, policies, premises and operating controls.

Payments, provider execution, bill payments, airtime/data, EFRIS submission and other external execution remain disabled until the relevant provider contracts, regulatory obligations, security controls and operational acceptance tests have been verified. Never enable these through an onboarding form or a client-controlled flag.

## Data and privacy controls

Use OID for identity and MFA, Opoint D1 for company/workforce operations, private R2 storage for approved documents and OEnd/Resend for transactional notifications. Telegram is for announcements, posts, releases and events only; it is not an authentication, account-linking or OTP channel.

Collect only information needed for a defined employment or operational purpose. Do not upload national identity documents, medical information, bank details, payroll data or other sensitive employee records until lawful basis, access controls, retention, deletion and audit requirements have been reviewed.

## Security invariants

- The first company is provisioned only by an owner-authorised, verified Otya ID identity.
- The API derives the acting identity from OID; request-body identity fields are never trusted.
- Company creation is idempotent and atomic.
- The database unique index is the final single-company enforcement layer.
- The API rejects any attempt to create another company after the first is present.
- A staging or test environment uses separate D1, credentials and identity bindings.
- No fake employees or test invitations are created in production.
- Company activation and financial/provider execution require separate explicit release gates.
- Every membership, assignment, permission and privileged action is auditable.
