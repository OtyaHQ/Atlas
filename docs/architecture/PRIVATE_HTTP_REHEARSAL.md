# Private Atlas HTTP recovery rehearsal

This extends the company-owned server SQLite rehearsal (PR #250). It uses the actual Atlas backend and SQLite adapter on Node 24 (built-in HTTP, fetch and SQLite). No additional npm runtime packages or Cloudflare bindings are required for these read routes.

## Run

Use only an isolated synthetic SQLite rehearsal file created with the canonical migrations by `bootstrapRehearsal`. Do not use a live database, customer export, or production credentials. A real recovery requires the approved restore and reconciliation procedure.

```sh
node --test backend/test/portable-sqlite-rehearsal.test.mjs
node backend/portable/http-host.mjs --synthetic-rehearsal /absolute/path/rehearsal.sqlite https://approved-private-identity.example 8788
curl http://127.0.0.1:8788/health
curl http://127.0.0.1:8788/v1/capabilities
```

IPv4 loopback only; exact loopback Host header required. Do not expose behind a public proxy. No browser session bridge, CORS, TLS listener, payment execution, background scheduler or write routes. Database opened read-only with query_only; only health, capabilities, identity, branches, products, overview and ledger entries are allowlisted. Health checks schema presence, not full readiness or identity availability.

OID stays authoritative. Configure its approved private HTTPS or IPv4 loopback HTTP origin explicitly. The adapter calls only /auth/verify, rejects redirects, forwards only bearer and Accept, bounds response size and times out fail-closed. No forged accounts, cached membership or fallback acceptance. Atlas-only tests inject synthetic identity responses; the separate OEnd cross-repository rehearsal tests the real private OID verifier with synthetic identities. Do not expose private OID publicly to make this work.

## Production gates

1. Restore a verified encrypted snapshot on isolated infrastructure; verify migration checksums, foreign keys, integrity, journal and reconciliation totals.
2. Bring up independent OID and private session handling; test revocation, MFA and access boundaries.
3. Adapt object storage, messaging, jobs and other bindings with contract tests.
4. Establish single write authority, failover fencing and recovery objectives before enabling write routes. No active-active financial writers or automatic provider retry after unknown outcomes.
5. Rehearse failback, independent backup restore, observability, rate limits and operational access controls. Require explicit approval for live money movement.

Canonical product names are Otya and Atlas. Technical identifiers (Worker, D1, migration ledger, API routes, package IDs) remain compatibility contracts, not product names.

## Independent encrypted cash/retail archives

New synthetic databases bootstrapped by `bootstrapRehearsal` carry a rehearsal-only marker (not a production schema migration). The local read-only host refuses files without this marker. Older synthetic files must be recreated using the current rehearsal bootstrap rather than manually marking arbitrary databases. Never import live data into them.

The local operator CLI uses private JSON config files (0600, absolute paths), a separately custodied 32-byte hex archive key file (0600) and private directories (0700). The reviewed Node 24 runtime needs no cloud account or network access for these commands:

- `node backend/portable/recovery-cli.mjs backup /private/backup.json`: config keys database, keyFile, directories (two to eight distinct directories). Stop the service and all writers first. The code requires rollback-journal mode, rejects sidecars, takes an exclusive SQLite transaction, checks the rehearsal marker, exact canonical migration ledger, SQLite integrity and foreign keys, synthetic staff subjects, absence of non-cash payment intents, and posted/reversed journal balance. It produces a bounded AES-256-GCM authenticated archive and independently verifies every immutable ciphertext copy against its SHA-256 digest.
- `node backend/portable/recovery-cli.mjs verify /private/verify.json`: config keys directories, digest. Verifies all selected copies against an independently retained expected digest without decrypting them.
- `node backend/portable/recovery-cli.mjs restore /private/restore.json`: config keys directory (backup copy directory), database (new absolute target path), keyFile, digest. Authenticates and decrypts the copy, privately stages and validates the complete SQLite database, then publishes without overwrite. A corrupted copy, wrong key or existing target is rejected. Temporary decrypted files may remain after a process crash; use an encrypted scratch/restore volume. Deleting a temporary file is not secure erasure.

Store copies in genuinely separate failure domains and the expected digest and archive key separately. Distinct directories alone are not proof of offsite durability. The marker is a synthetic scope guard, not a forensic classification or permission to process real records. The test exercises actual company setup, stock, cash session and sale posting, balanced journal accounting and replay of the same sale idempotency key after restore. It verifies cash/stock counts, read-only access and membership restrictions. No provider execution or live data is included.

This is independent Atlas archive recovery, not automatic financial failover, complete production backup coverage or distributed single-writer fencing. The restored file is an inactive candidate; only the read-only private host is supported. Reconcile OID and Atlas recovery points, independently fence all prior writers, and verify transaction/provider reconciliation before authorizing any future write-enabled installation.

## Explicit synthetic branch management

The read-only host remains the default. For isolated synthetic files only,
`--synthetic-branch-management` enables the canonical POST /v1/branches route
with verified local OID, active owner/admin membership, exact idempotency and
audit rules. The database and parent directory must be private. An exclusive
local writer directory prevents two instances of this host from writing the
same file; cold archive creation refuses to run while that marker exists.
A crash may leave a stale marker; investigate and fence the old writer before
removing it. This is not distributed fencing or permission to activate production.
Sales are readable for explicit synthetic receipt projection; no sale, payment,
provider, stock or cash writes are exposed by this host.

Cold archives now acquire the same exclusive local writer marker before opening SQLite, and keep it until the archive transaction and database close finish. A cooperating writer cannot start during that interval; an existing marker refuses the archive. Both the writable host and cold archive reject hard-linked database aliases, which would otherwise have distinct marker paths. The marker is removed after ordinary failures as well as success. Stale markers after an unclean crash still require manual investigation and fencing; this does not establish distributed authority.

Explicit `--synthetic-catalog-management` enables the existing canonical product creation route in addition to synthetic branch creation. The default and branch-only modes still deny product writes. Atlas enforces the existing company work-area and role checks, normalizes whole UGX amounts, audits product creation and prevents duplicate SKUs. Catalog creation does not initialize stock, move cash, post a sale, edit prices or enable any carrier. The staff BFF adds a separate opt-in and owner/admin boundary. A failed or ambiguous response is never automatically retried; verify the SKU in the catalog first.
