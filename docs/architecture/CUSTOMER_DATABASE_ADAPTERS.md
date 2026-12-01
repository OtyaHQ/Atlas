# Customer-owned Opoint database adapters

**Status:** architecture RFC and isolated conformance spike. No production database provider is changed by this document.

## Decision

Relational persistence belongs to the Opoint application/backend because Opoint owns its business schema, financial transaction rules, repositories and migrations. Otya Engine owns only its independent operator-local key/value storage and distribution compatibility metadata. Engine's existing SQLite key/value adapter must never be treated as Opoint's relational database connector.

The current Otya-operated Opoint Worker remains on its existing Cloudflare D1 profile. A customer-selected database is a separate deployment profile and must be introduced incrementally, with the same Opoint domain and authorization rules.

## Verified current boundary

- The production Opoint API is implemented around a Cloudflare D1 binding and SQLite-specific schema inspection, query placeholders, batches, migrations and triggers.
- The JavaScript Worker currently expects a D1 object with prepare/bind/first/all/run/batch semantics.
- The Python Worker is a narrow parity slice for GET /health and GET /v1/capabilities; it is not a general database layer or a full Python business API.
- The repository's Prisma schema declares PostgreSQL, but that alone does not prove the Opoint Worker, its D1 migrations or its financial transaction paths are portable to PostgreSQL.
- The Engine SQLite adapter stores operator-local namespaced key/value state. It is not the Opoint business store.
- OWeb is a client of the Opoint API. It must never connect directly to any Opoint database.

## Target deployment profiles

| Profile | Database owner | Current status | Intended scope |
|---|---|---|---|
| Otya-operated profile | Otya | Existing D1 profile; preserve unchanged | Current Opoint ecosystem deployment |
| Customer server profile | Customer | PostgreSQL is the first candidate; conformance and migration work pending | One database per customer company installation |
| Single-workstation local profile | Customer | SQLite is a candidate only; application schema and durability not validated | One local Opoint authority on one workstation |
| Multi-till local profile | Customer | PostgreSQL is the candidate; not yet supported | One local server/database used by all tills over the LAN |
| MySQL/MariaDB | Customer | Not supported | Consider only after requirements and conformance work |
| Firestore | Customer | Not a relational replacement | Requires a separate data model and application adapter; do not advertise as a drop-in choice |

Supabase may be evaluated as a managed PostgreSQL host after the PostgreSQL adapter is proven. It is not a separate relational engine and its Auth, storage and edge services are separate optional capabilities.

## Required architecture

### 1. Domain and repository ports

Opoint route handlers must depend on typed Opoint-owned repository interfaces and a unit-of-work/transaction boundary, not directly on a provider binding.

The first vertical slice should cover a cash retail sale with:
- company and branch authorization resolved by Opoint before repository calls;
- server-side product and stock validation;
- a company-scoped idempotency record;
- sale, stock movement, cash movement and balanced journal writes in one database transaction;
- immutable posted journal history and controlled reversals;
- audit/outbox records committed atomically with the business operation.

Do not expose a generic raw SQL tool to route handlers or clients. Provider-specific SQL remains inside each adapter. Database selection must not change Opoint authorization or business rules.

### 2. Provider adapters

The D1 adapter remains authoritative for the existing Worker profile. Its current behavior and tests must remain green.

The PostgreSQL adapter is the first standalone server candidate. It must use parameterized queries, TLS where remote, a least-privilege app role, explicit transaction boundaries, bounded connection pools, statement timeouts and safe error mapping. A connection endpoint or successful SELECT 1 is not proof that the Opoint business schema is compatible.

SQLite can only be enabled for a single-workstation Opoint profile after its own relational schema, locking/concurrency behavior, crash recovery, backup/restore and application transaction tests pass. Do not share one SQLite file across tills over SMB/NFS.

### 3. Schema and migration ownership

Opoint owns its migration chain. A customer installation receives a dedicated database or explicitly namespaced Opoint schema. Never infer the meaning of unrelated customer tables or write outside Opoint-owned objects.

Migrations must be:
- forward-only and versioned;
- engine-specific where syntax or constraints differ;
- previewable with an exact list of affected objects;
- blocked until a verified backup is available;
- separately approved by the customer;
- tested for rollback/recovery behavior, even when the migration itself is forward-only.

No automatic DROP, TRUNCATE, destructive rewrite or silent data import. Uninstall preserves customer data by default.

### 4. Secret and connection lifecycle

Database URLs, usernames, passwords, certificates and private keys are secret values, not manifest fields or browser configuration. Resolve them from the customer's OS/host secret manager at runtime. Do not:
- commit DSNs or real credentials to Git;
- print connection strings, query parameters or provider tokens in logs;
- return a credential through OWeb, Android, developer portal or MCP;
- store customer database credentials in the Otya owner's Cloudflare account.

Preflight should return a bounded status and actionable non-sensitive reason, never the secret value.

## Support matrix and release labels

Do not call a database supported just because its driver can connect.

| Database/host | Current statement |
|---|---|
| Cloudflare D1 | Existing Otya-operated profile only; keep current implementation intact |
| PostgreSQL 16 | CI test service for a synthetic relational contract only; not yet an installable Opoint adapter |
| SQLite | Engine-local key/value adapter exists; Opoint relational/local retail support is not validated |
| Supabase PostgreSQL | Candidate host after Opoint PostgreSQL adapter, RLS/role and connection tests |
| MySQL/MariaDB | Not implemented |
| Firestore | Not a relational substitute; no Opoint adapter |

The release catalogue must distinguish planned, experimental, CI-tested, manually verified and production-supported states. The current spike is CI-tested relational behavior, not production Opoint database support.

## First spike delivered by this branch

The test-only relational spike runs the same basic contract tests against in-memory SQLite and a real PostgreSQL 16 service in CI. It verifies:
- parameterized company-scoped reads;
- idempotency uniqueness per company;
- integer amount constraints and foreign keys;
- atomic rollback across sale and journal writes;
- balanced journal fixtures.

Its temporary tables are isolated from the application schema. The existing Opoint backend JavaScript tests and schema checks remain in the same CI job and are not rewritten. Existing D1 test doubles do not constitute a full real-D1 end-to-end test; that remains a separate integration gate.

## Migration sequence

1. Inventory all D1-specific routes, statements, batches, triggers, migrations and transaction invariants.
2. Define the Opoint-owned repository and unit-of-work interfaces around one low-risk but financially complete vertical slice.
3. Keep the current D1 path as the compatibility baseline and implement a D1 adapter behind the same ports.
4. Implement PostgreSQL for that same slice and run the identical application-level tests against a real service.
5. Prove company/branch isolation, duplicate requests, concurrent posting, rollback, crash recovery, backup/restore and migration previews for both adapters.
6. Add a single-workstation SQLite profile only after app-level durability and local identity are proven.
7. Do not route production traffic to a new adapter until staging parity, operational recovery and an explicit migration approval exist.

## Production safety

This RFC and its test harness do not change production D1, the current Cloudflare Worker, OEnd/OID bindings, domains, secrets, financial records or customer data. Do not switch an environment variable or database URL to trigger a production provider migration.
