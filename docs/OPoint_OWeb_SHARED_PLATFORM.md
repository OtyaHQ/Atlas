# Opoint and OWeb: one platform, two clients

## Product decision

Opoint is one business application/platform. It has two primary end-user clients:

- Opoint Android application.
- OWeb browser client.

They are not two business products and must not develop separate sources of truth. Both use the same Opoint API version, identity, company membership, branch authorization, domain services, financial records and audit history.

OWeb is also the official Otya website and ecosystem portal. This gives the OWeb codebase three distinct web experiences:

1. Public Otya website — product information, project catalogue, documentation and Engine release discovery.
2. Opoint browser workspace — the browser client for an authorized Opoint company user.
3. Otya owner/developer portal — protected operator tools and developer resources for the Otya ecosystem.

The codebase and design system can be shared; identity realms, sessions, permissions and data boundaries cannot be blended.

## Deployment and host boundaries

The Otya public OWeb deployment is operated in the Otya owner's Cloudflare account. That Cloudflare account is not the hosting account for every Opoint company.

A customer-owned Opoint installation has its own Opoint API/runtime, database, identity configuration, secrets, provider accounts, domains, backups and update lifecycle. The customer may deploy an OWeb browser client next to that installation. The Opoint API remains the only authority for business data and financial operations.

The Otya owner console is for Otya operators only. Its Cloudflare integration must use a server-side control API with narrow scopes, owner authorization, audit history and explicit confirmation for resource mutations. Cloudflare credentials must never enter the browser bundle or Opoint mobile client. Company staff roles must not grant Otya owner-console access.

## API and security contract

- Android and OWeb use the same versioned Opoint API.
- OWeb browser authentication uses a secure server-side session/BFF boundary; never store provider tokens or database credentials in browser code.
- The API validates person identity, active company membership, branch access, role, action permission and resource ownership on every request.
- OWeb never connects directly to the primary database.
- All money-moving operations remain server-authoritative, idempotent, journaled and audited.
- A provider timeout remains pending/unknown until verified; a client or AI tool cannot mark an unconfirmed provider action as completed.

## Local and offline retail

The Opoint product should support a customer-operated local deployment profile when the matching Engine runtime, Opoint API, business schema, durable database, backup/restore and recovery gates are completed.

When deployed locally, Android and OWeb can reach the customer's local Opoint API over the LAN where the client supports that configuration. The public Otya website and internet connectivity must not be required for local operations. External payments, messaging, remote backups, updates and other cloud integrations still require their providers; the user interface must show when those capabilities are offline. Disconnected drafts are not settled ledger entries.

This is a target profile, not a claim that the local installer and offline ledger are already released.

## MCP boundary

An optional Opoint MCP server may expose selected business functions to an AI client, but it must call the same authorized Opoint API. It must not connect directly to D1, PostgreSQL or SQLite, use a generic database query tool, or bypass company/branch permissions.

The first Opoint MCP release should be read-only. Later draft or write tools must use the caller's delegated identity, narrowly scoped permissions, server-side idempotency and audit. High-impact financial operations require a separately approved human workflow; an AI request alone is not approval. Opoint MCP is separate from the local Otya Engine operator MCP service.

## Implementation status

The current Flutter repository contains one client project with Android and Web targets. OWeb's separate static repository currently provides the public portal shell; the secure browser session bridge and live Opoint workspace remain implementation work. The owner console and Cloudflare control API are not enabled by this document.

Do not change production Cloudflare resources, secrets, database migrations or live account configuration as part of this architecture correction.
