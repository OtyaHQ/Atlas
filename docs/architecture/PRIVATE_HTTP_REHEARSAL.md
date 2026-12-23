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

OID stays authoritative. Configure its approved private HTTPS or IPv4 loopback HTTP origin explicitly. The adapter calls only /auth/verify, rejects redirects, forwards only bearer and Accept, bounds response size and times out fail-closed. No forged accounts, cached membership or fallback acceptance. Tests inject synthetic identity responses; no real independent OID instance has been validated. Do not expose private OID publicly to make this work.

## Production gates

1. Restore a verified encrypted snapshot on isolated infrastructure; verify migration checksums, foreign keys, integrity, journal and reconciliation totals.
2. Bring up independent OID and private session handling; test revocation, MFA and access boundaries.
3. Adapt object storage, messaging, jobs and other bindings with contract tests.
4. Establish single write authority, failover fencing and recovery objectives before enabling write routes. No active-active financial writers or automatic provider retry after unknown outcomes.
5. Rehearse failback, independent backup restore, observability, rate limits and operational access controls. Require explicit approval for live money movement.

Canonical product names are Otya and Atlas. Technical identifiers (Worker, D1, migration ledger, API routes, package IDs) remain compatibility contracts, not product names.
