# Opoint customer-owned distribution model

**Status:** superseded historical proposal. On 2026-12-21 the owner confirmed Opoint and OWeb are company-only software; do not implement standalone customer distribution, customer provisioning or alternative customer database/identity profiles. Preserve existing Otya production and staging resources. The following historical proposal is retained for context only, not as an active engineering mandate.  
**Applies to:** Opoint application, its client packages, and the companion OWeb browser workspace.

## 1. Two deployment profiles must remain distinct

### Existing Otya ecosystem profile

The current Opoint production environment is operated as part of the Otya ecosystem. It currently uses the private Opoint Cloudflare Worker, Cloudflare D1, R2/Queues/other Cloudflare services as configured, and Otya ID/OEnd service integration.

This profile remains intact while the standalone distribution is designed and tested. Do not delete, re-home, rename or migrate current production resources or identity dependencies as part of the distribution work.

### Customer-owned profile

The product we sell/provide to a customer is the Opoint software distribution. The customer installs and operates it in infrastructure they control. Otya supplies software, packages, updates and supported integration adapters; Otya does not host the customer's business application or database by default.

Each unrelated customer company receives a separate installation boundary. The standard model is one Opoint installation per company, with that company's branches/outlets managed inside it. There is no shared cross-company Opoint database or Otya-hosted customer pool.

Customer-owned infrastructure can be a Linux server, a cloud account or another explicitly supported host. The customer owns its provider accounts, domain, database, secrets, billing and backups.

## 2. Database ownership and integration

The customer's selected database is the system of record. Opoint must integrate with an existing supported database instead of silently creating a new Otya-hosted database or forcing every customer onto Cloudflare D1.

Otya Engine will provide a provider-neutral database adapter contract. Opoint must publish a precise supported-engine/version matrix and use explicit adapters. Planned order:
1. preserve the current SQLite adapter for local/embedded use;
2. implement and test PostgreSQL for customer-managed database deployments;
3. add MySQL/MariaDB and provider-specific adapters when product requirements justify them;
4. keep D1 as one optional Cloudflare adapter and retain it for the existing ecosystem profile.

A successful install must not imply arbitrary database support. Unknown drivers or unsupported versions fail closed with an actionable diagnostic.

Opoint owns its own application schema and versioned migrations; the customer owns the database service and underlying data. Use a documented Opoint schema boundary or dedicated Opoint database/schema. Never modify unrelated tables. Connection credentials must be stored in a protected OS/host secret store and only referenced by name in configuration.

Production migration requirements:
- verify host, database version, TLS and least-privilege permissions;
- display a migration preview and exact affected Opoint-owned objects;
- require a customer-approved backup and explicit approval;
- use forward-only, versioned migrations with integrity checks;
- never drop/overwrite customer data as an automatic upgrade step;
- provide verified backup/restore and recovery instructions;
- keep credentials and personal/financial data out of logs.

If a customer has an existing database schema that is not compatible with Opoint, the integration needs a reviewed adapter/mapping or a dedicated Opoint-owned schema. Opoint must not guess table meaning or take control of unrelated schemas.

## 3. Opoint application and client channels

Opoint remains the authority for business rules, company membership, branches, staff access, retail, inventory, financial records, journals, provider operations and audit history.

The customer-owned distribution includes the supported Opoint API/backend and supported client packages. Each client talks to its own installation and uses the installation's configured identity and API endpoints. Do not bake Otya production URLs, company IDs, Cloudflare account IDs or credentials into customer builds.

Authentication is local to the customer's installation by default. OIDC federation with Otya ID or another identity provider can be an explicit option, but it is never required to operate a standalone installation. Opoint still enforces its own company membership, branch, role and financial permissions after authentication.

A native desktop/computer application is a separate product deliverable from OWeb and from the existing Android/Web Flutter target. It must have its own approved platform targets, source/build configuration, installer, signing and release checks before being called available.

## 4. OWeb relationship

OWeb is the authenticated browser workspace used by people accessing their Opoint installation from computers and other browser-enabled devices. It is installed/deployed in the customer's environment and can use a customer-controlled workspace domain.

OWeb communicates with the corresponding Opoint installation through authenticated, versioned Opoint API endpoints. It must not connect directly to Opoint's primary database, duplicate financial rules or bypass Opoint membership and authorization checks.

OWeb is the Opoint browser client, not the Opoint backend, not a marketing-site builder, and not a native desktop executable. The OWeb repository now has an initial static browser-workspace shell, but the API/session integration and complete workspace are not yet implemented.

## 5. Isolation and external services

- A customer's installation has its own database, signing keys, identity configuration, secrets, object storage, queues, domains and provider connections.
- A branch is a business subdivision within its company's installation, not a separate cross-customer tenant.
- External payment, SMS, email, identity, push and storage integrations are configured per customer installation with that customer's permitted credentials/accounts.
- Otya may provide optional managed email/push services only through an explicit service contract and documented data handling. The standalone product must still work without any mandatory Otya-hosted dependency.
- No secret or production database connection belongs in Flutter/web bundles, Git, a distribution manifest or browser local storage.

## 6. Install and update lifecycle

The customer installer must validate the distribution signature, package digest, Engine compatibility, host adapter, database driver/version, required configuration and provider scopes before installation.

The plan must identify:
- files/services/components that will be installed;
- customer-controlled resources that will be accessed or changed;
- database objects and migrations;
- domains, routes, ports and network exposure;
- secret names and where the customer must configure them;
- backup requirements and recovery process.

The installer first produces a non-mutating preview. Production install or migration requires customer approval. Upgrades need compatibility checks, staged rollout, health verification and a tested rollback/recovery path. No destructive uninstall or automatic customer-data deletion is permitted.

## 7. Current status and migration guardrails

The existing production Opoint service remains on the current ecosystem profile. The repository also has a customer-owned distribution target, but a package installer, generic database adapter contract, production PostgreSQL adapter, local identity, signed artifacts, full OWeb package and desktop client are not yet delivered.

Do not claim that the current Cloudflare/D1 configuration is already a general customer installer. Do not point a customer build at `api.otya.site` by default. Do not migrate the current Opoint production database or remove OID/OEnd until the standalone profile passes separate end-to-end and recovery tests.

## 8. Acceptance tests

- Two separate customer test installations have different databases, secrets, identity issuers and provider accounts.
- An installation can operate without a central Otya account or mandatory Otya-hosted API.
- Opoint uses only the configured customer database adapter and fails closed on unsupported versions.
- A customer database with unrelated tables is unchanged after installation, upgrade and uninstall.
- OWeb uses only the associated Opoint API and rejects incompatible API versions.
- Branch access, company membership, financial authorization and audit checks are enforced server-side.
- Production migrations require a verified backup, preview and explicit approval.
- A customer can export and restore its data using documented customer-controlled processes.


## Database implementation status — important distinction

The existing Opoint Python Worker package is currently a staged Cloudflare implementation that reads D1; its documented first parity slice contains health and capability routes and does not yet make financial writes/provider execution authoritative. The current Otya ecosystem profile and its D1 migration history must remain intact.

The Otya Engine's SQLite adapter is for the Engine's own operator-local namespaced key/value state. It is not an Opoint business relational database connector and does not provide PostgreSQL/MySQL support to Opoint. Opoint's business database adapters and transaction/schema contracts belong in the Opoint backend, where business authorization and financial invariants are enforced.

Standalone customer database support is therefore a separate Opoint backend milestone: preserve D1 for the existing ecosystem profile, define an Opoint relational repository/transaction abstraction, and introduce customer-managed PostgreSQL as the first server adapter. MySQL/MariaDB should be added only after a real requirement and adapter conformance test suite. Until these adapters and the customer installer are delivered, the standalone distribution must state its database support matrix honestly and must not claim that it can connect to arbitrary existing databases.


## Offline local retail deployment

The `offline_local` topology is a customer-owned deployment profile. It uses one local Opoint server/database per company installation and allows Android and OWeb clients on the store LAN. It does not create independent per-till ledgers or treat a queued financial draft as settled. See [the local/offline retail architecture](LOCAL_OFFLINE_RETAIL_ARCHITECTURE.md) for topology, identity, provider limits, backup and acceptance requirements. The local server and full offline sync are target architecture, not a released capability.
