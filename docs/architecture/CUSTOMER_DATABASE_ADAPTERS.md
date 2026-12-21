# Opoint customer database adapters

**Status:** superseded historical design; no standalone PostgreSQL adapter is implemented. Customer database adapters are outside the 2026-12-21 company-only scope. The existing D1 system remains authoritative; the following is retained as historical technical analysis.  
**Scope:** Opoint business persistence for customer-owned installations.  
**Current production profile:** unchanged Cloudflare Worker + D1 under the Otya ecosystem.

## 1. What exists today

The current Opoint API and schema are designed around Cloudflare D1/SQLite semantics. The backend has D1-specific SQL, migration scripts, integrity triggers, sqlite_master schema inspection, D1 batch transaction paths and Wrangler D1 bindings.

The staged Python Worker at backend/python/ is not yet a full replacement business API. Its current source only mirrors the low-risk GET /health and GET /v1/capabilities contracts. Its health check queries sqlite_master and the Opoint D1 migration ledger. It has no business write routes or customer-selected relational adapter.

The existing D1 profile is retained for the Otya-operated ecosystem deployment. A standalone customer-owned distribution is a separate future deployment profile. This document does not change, migrate or reconfigure any current Worker, D1 database, identity binding or production route.

## 2. Engine storage is not the Opoint database

Otya Engine's Storage interface and Linux SQLite adapter provide bounded, namespaced key/value transactions for the Engine's own local operator state (configuration and control-plane metadata). They do not implement Opoint's relational business schema, SQL migrations, inventory, sales, payment intents, cash sessions, journal entries, or financial integrity rules.

Do not route Opoint business records through the Engine KV store. Do not claim that because Engine has SQLite support, Opoint can already connect to SQLite/PostgreSQL/MySQL databases. The Engine distribution descriptor can declare required database engines, versions and capabilities; the actual business DB adapters belong to Opoint.

## 3. Target adapter architecture

Separate Opoint domain/business services from persistence and from the host runtime.

    Opoint API / authentication context / authorization
                        |
                        v
           Opoint domain services and use cases
                        |
                        v
         Opoint repository + transaction contracts
                        |
              +---------+-----------+
              |                     |
              v                     v
        D1 adapter              PostgreSQL adapter
        current ecosystem       standalone customer host
              |                     |
              v                     v
        Cloudflare D1           Customer-owned PostgreSQL

Opoint remains the only authority that decides whether a business action is allowed. Repositories enforce company/branch scoping in conjunction with service-level authorization; an adapter must never accept client-supplied roles or turn database connectivity into authorization.

The repository contracts should be expressed in the Opoint backend/domain layer, not in Otya Engine core. They must represent actual domain operations and transactional invariants rather than a lowest-common-denominator SQL string interface.

## 4. Migration is a deliberate compatibility project

D1 uses SQLite semantics. Existing D1 migrations and SQL cannot be copied wholesale to PostgreSQL. PostgreSQL has different data types, constraint/trigger syntax, transaction semantics, locking behavior, indexing, sequence/identity behavior and isolation choices. The prior PostgreSQL/Supabase schema also used enums, Decimal values and relational behavior that require an explicit mapping.

The database abstraction must not erase important semantics. Keep the domain logic common where possible, but allow separately reviewed provider-specific schema migrations and SQL implementations.

For each adapter, prove:
- exact monetary precision and integer UGX policy;
- foreign-key and uniqueness enforcement;
- append-only posted journals and balanced debit/credit guards;
- stock decrement and sale posting atomicity;
- cash-session lifecycle and provider-float non-negative constraints;
- idempotent request and provider webhook processing;
- company/branch authorization and cross-company isolation;
- concurrency, deadlocks/locking and retry behavior;
- outbox/inbox commit ordering and durable event recovery;
- timeout/disconnect behavior and transaction rollback;
- backup/restore and migration compatibility.

Do not replace triggers with untested application-only checks. Every invariant must be demonstrated for each adapter through a shared conformance suite plus database-specific integration tests.

## 5. Initial delivery order

1. Inventory every D1-specific query, binding, batch, trigger, migration and schema-readiness assumption in the current Opoint Worker and Python parity package.
2. Define Opoint repository interfaces around core aggregates and atomic operations. Preserve the current D1 implementation behind those interfaces without changing its output or production deployment.
3. Add the PostgreSQL schema/migration set for a disposable customer-owned test environment. Do not reuse D1 migrations as though they were portable.
4. Implement a PostgreSQL repository/transaction adapter using a Python driver compatible with the chosen standalone server runtime; choose the runtime and driver only after a reviewed compatibility spike.
5. Run identical repository contract tests against D1 and PostgreSQL using synthetic fixtures, including adversarial company/branch and financial cases.
6. Add migration preview, backup verification, explicit customer approval and restore rehearsal.
7. Publish a support matrix containing database engine, supported version range, Opoint distribution version, adapter version and any unavailable capabilities.
8. Only after a customer-host installation and upgrade rehearsal should PostgreSQL be declared supported in an Opoint release.

SQLite for Opoint standalone may be evaluated separately for embedded/small installs, but must not be conflated with the Engine's private key/value adapter. Add it only after write-concurrency, backup, file-permission and restore testing proves it suitable for the required Opoint workload.

MySQL/MariaDB are later candidates, not implied by generic SQL support. Only add an engine with a real requirement and full conformance coverage.

## 6. Connection and credential contract

An install profile may record a database engine, hostname/endpoint, port, database/schema name, TLS policy, connection pool bounds and the name of a secret reference. It must not contain the raw database password, private key or long-lived access token.

- Resolve credentials from the customer's OS secret store or host secret manager.
- Require TLS and validate certificates for remote connections.
- Use a dedicated least-privilege database account for one Opoint installation.
- Restrict network access to the customer-selected host/app environment.
- Bound idle/max connections, query timeouts and transaction duration.
- Never log connection strings, credentials, query parameters containing personal data, or raw records.
- Rotate/revoke credentials without rebuilding browser or mobile client packages.
- Ensure the browser workspace never sees DB credentials; OWeb calls Opoint APIs only.

Two customer companies receive separate installation identities, secrets, databases or explicitly isolated schemas, provider connections, domains and backup/restore lifecycle. The default is not one shared Otya-hosted database.

## 7. Schema ownership and integration with an existing customer database

Opoint should not guess the meaning of a customer's existing tables or silently take ownership of an existing ERP schema.

Supported modes must be explicit:
- **Dedicated Opoint database:** recommended default; Opoint owns its schema and migrations.
- **Dedicated Opoint schema/namespace:** allowed only where the database engine supports the required isolation and privileges.
- **Reviewed existing-system integration:** explicit mapping/adapter for selected external entities; do not mutate unrelated customer tables or make Opoint's financial ledger depend on undocumented third-party tables.

The installer must report the exact objects it will create or access. It must fail closed when a requested database/schema is unsupported or ambiguous.

Migrations are forward-only by default and limited to Opoint-owned objects. Never automatically DROP, TRUNCATE or rewrite unrelated customer tables. A migration preview, verified pre-migration backup and explicit production approval are required. Restore must be tested into a disposable target.

## 8. Customer-owned identity and host boundary

Opoint's local business authorization remains independent of the authentication provider. A customer-local identity provider is the standalone default; OIDC federation may be configured explicitly. Existing Otya ID/OEnd remains valid for the current ecosystem profile, not a mandatory standalone dependency.

Company membership, branch access, role, work-area permissions and financial authorizations are resolved server-side for every protected API operation. The database adapter must not accept a browser-provided company, branch or role as authority.

## 9. Release and acceptance criteria

- Current D1 API and schema contract tests stay green with no change to current production data or routes.
- PostgreSQL repository/transaction contract suite runs against a real PostgreSQL service in CI.
- The same synthetic fixtures prove identical business outcomes and authorization on D1 and PostgreSQL.
- Journal balance, immutability, stock, cash, float, idempotency, isolation and recovery invariants pass adapter-specific tests.
- Migrations affect only the documented Opoint-owned schema boundary.
- Unsupported engine/version fails with an actionable diagnostic.
- Connection secrets are resolved at runtime and never appear in manifests, frontend bundles or logs.
- Install, upgrade, backup, restore and rollback are rehearsed on disposable customer-owned infrastructure.
- Only then may PostgreSQL be listed as supported for a standalone Opoint release.
