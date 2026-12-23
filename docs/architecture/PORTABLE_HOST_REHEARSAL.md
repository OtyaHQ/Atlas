# Opoint portable-host rehearsal (not a deployable production profile)

Opoint's production Worker and D1 remain unchanged. The Node/SQLite compatibility adapter in backend/portable is a narrow, single-connection rehearsal implementation of the repository's existing prepare/bind/first/all/run/batch surface. It is not a general D1 emulator or a PostgreSQL adapter. Do not use it with arbitrary SQL, real customer data or public traffic. The test uses a temporary SQLite file and in-process synthetic OID fixture; the test identity is never exported as an HTTP service.

Run from the repository root using Node 22 (CI) or Node 24 (locally exercised):
```sh
node --test backend/test/portable-sqlite-rehearsal.test.mjs scripts/apply-opoint-production-migrations.test.mjs
```

No npm dependencies, Cloudflare account, credentials, provider APIs or network are required. Test creates a fresh temporary database using backend/schema/bootstrap.sql and the reviewed 0004–0015 migrations, validates exact ledger entries against the shared reviewed catalog, verifies the historical 0011 file hash and explicitly records its missing ledger row **only in this local rehearsal**; checks forward 0012–0015 source digests. Earlier historical ledger entries are compared to the reviewed checksums, not claimed to be fresh byte-level proof of those historical DDL files. No change to historical migrations or cloud schema.

The same backend/src/index.mjs business code is exercised with the local adapter: health, identity denial, founder bootstrap, idempotency, company scope, setup-mode lock, product, opening stock, cash drawer session, cash sale, duplicate replay, insufficient stock, balance and cold-copy recovery. A direct synthetic fixture update models an already-approved active company for retail parity; production governance activation is not bypassed or certified by this test. No payment provider is called and no noncash payment is produced.

## What must happen before an Otya-owned physical server is usable
- Rehearse OID with the real authentication implementation, session keys, revocation, recovery and verified-email/phone boundaries; provide an explicitly configured private service client, never the synthetic test identity.
- Implement restricted Node HTTP host with body/time limits, reverse proxy/TLS, private service wiring, safe deployment and supervision. Keep OEnd as the sole public ingress. This adapter deliberately has no HTTP listener.
- Exercise every remaining domain route, concurrency, durable idempotency, retry/outbox, migrations and backup/restore under load. SQLite's single-writer profile is appropriate to assess for a small private installation; PostgreSQL would require separately tested SQL/repository migrations, not a connection-string swap.
- Port R2/KV, scheduled jobs, queues and workflow semantics behind Otya-owned contracts; test their consistency, retention and security requirements before cutover.
- Restore encrypted production exports only in separately authorized isolated recovery drills. Keep verified immutable backups off-host; disk redundancy is not backup. Document power, connectivity, security patching, UPS and failover.
- Complete deployment artifact reproducibility and migration/cutover approval before routing customer traffic. The existing Cloudflare deployment stays authoritative throughout.

Company-only Otya-operated server ownership is the scope, not a new customer database product or SaaS tenancy model.
