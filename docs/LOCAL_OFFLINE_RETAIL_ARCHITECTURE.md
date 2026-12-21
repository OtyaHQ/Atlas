# Opoint local and offline retail architecture

**Status:** superseded historical distribution proposal. Customer-owned/offline server distributions are outside the 2026-12-21 company-only scope. Retain the following safety principles for any separately reviewed internal offline resilience work; no alternate authority, local identity system, separate company or provider execution is approved.

## 1. One Opoint system, two clients

Opoint is one business product and business API. The Flutter Android application and OWeb browser workspace are two clients of the same installation. They must not create separate ledgers, inventory authorities, company membership or branch-permission systems.

- Android is the phone/tablet client.
- OWeb is the canonical Opoint browser client for the existing Otya ecosystem profile and future customer-owned standalone installations. The public corporate website remains on the existing OEnd asset route; OHub remains the developer/partner documentation surface.
- Opoint API owns every business and financial decision.
- A future native desktop application is a separate client; OWeb is not a native desktop app.

OWeb's `otya_ecosystem` profile uses the existing OEnd/OID-backed Opoint environment. Its `customer_owned` profile connects to one customer's local Opoint API and identity/session authority. The offline-local topology is a customer-owned deployment, not a shared Otya-hosted service.

## 2. Installation profiles

Maintain three explicit deployment profiles. The standalone target is one Opoint installation per customer company; a single installation may serve that company's multiple branches/tills, but it never shares a business database with another company:

| Profile | Runtime/data owner | Identity | Intended use |
|---|---|---|---|
| `otya_current` | Current Otya-operated Cloudflare Workers/D1/R2 resources | Otya ID plus Opoint company/branch authorization | Existing Opoint environment; preserve unchanged |
| `customer_cloud` | One customer's Cloudflare/AWS/other supported host and database | Customer-local identity by default; optional OIDC federation later | Customer-operated connected deployment |
| `offline_local` | One customer's local computer or store server and local database | Installation-owned local identity and roles | Retail operations without Otya hosting or required internet access |

One standalone Opoint installation belongs to one customer company. That company can configure many branches, outlets, tills, workers and departments. Do not turn branches into company records, and do not weaken the single-company guard to implement this deployment model.

## 3. Local deployment topology

### Single workstation / single till

```text
One store computer
  Otya Engine local host (future service/supervisor)
    Opoint API and retail modules
      Local embedded database (SQLite only after Opoint adapter tests)
      Local private document/receipt storage
  Opoint Android client (optional, via local network)
  OWeb browser client (localhost or local store host)
  Customer-controlled backup device
```

### Several tills on one store network

```text
Store LAN
  Local store server
    Otya Engine local host
      Opoint API
        Local PostgreSQL service (planned/tested adapter required)
  Till A / Till B / Android devices / browser clients
  Local backups to customer-controlled media
```

The clients call one store API. Do not have multiple computers open a shared SQLite file over SMB/NFS. Do not create independent ledgers per till and merge balances later. The local server is the authoritative store instance.

Multiple branches can each have their own local instance under the same company. Cross-branch central reporting and inter-branch transfers require an explicit sync/event protocol and reconciliation process; they are not supplied automatically by offline mode.

## 4. Database rules

- Keep Cloudflare D1 as the current profile's database and as an optional adapter only where its host/API contract is tested.
- PostgreSQL is the first planned customer-managed server database for multiple tills.
- SQLite may support a one-workstation deployment after Opoint's relational schema, concurrent access, transactions, durability, backup and recovery have been tested.
- Supabase may be used as a managed PostgreSQL service only after the Engine adapter and Opoint compatibility tests pass.
- Firestore is not a drop-in substitute for Opoint's relational financial schema.
- Engine's current SQLite key/value adapter is not the Opoint transaction database and must never be used as one.

Opoint owns its schema contract and migrations. The customer owns the database service, account, billing, data, backups and retention policy. Migrations must use a namespaced Opoint schema, preview, backup precondition and explicit approval. Never overwrite unrelated customer tables or silently provision a vendor database.

## 5. What can work offline

The target offline profile can support operations whose full authority and data are local:
- product and price lookup from the local catalogue;
- cash retail sales and cash-drawer workflows;
- local stock movements, receiving and stocktake;
- shift opening/closing, cash counts and local approvals;
- locally available staff sign-in and branch/role checks;
- receipts and reports from data already on the local installation.

The following require internet and their relevant external provider unless a separately reviewed local protocol exists:
- MTN MoMo and Airtel Money;
- bill payments and airtime/data;
- external payment processing and bank confirmation;
- remote OTP, email and push delivery;
- cloud backups, external sync and federation.

The app must hide or clearly disable provider-only workflows when the provider cannot be reached. A timeout is not a success or a failure. Keep the state pending/unknown until Opoint reconciles it with the authoritative provider. No cash or provider balance may be inferred from a client notification.

## 6. Android and browser behavior

Android and OWeb use the same versioned Opoint API. In a local retail deployment:
- both clients connect to the local Opoint server over the store LAN;
- the server enforces company, branch, role and financial permissions;
- clients may keep limited local read caches and queued drafts;
- queued financial operations carry stable idempotency keys and installation/device identity;
- the server verifies current policy and business state before posting;
- every replay is deduplicated and audited;
- an offline draft is visibly different from a server-posted transaction.

Do not store authoritative financial balances as independent device truth. Local cache conflicts must not overwrite a posted journal entry. Corrections to a posted transaction use controlled reversals, not editing the original record.

## 7. Identity and local security

The current Otya-operated profile continues to use OID authentication and Opoint's separate company/branch authorization. The offline profile must not require an OID network call or an Otya account to sign in.

The future local profile needs:
- first-run administrator bootstrap on the local installation;
- password/passkey policy and optional local MFA where supported;
- secure local sessions and revocation;
- per-company users, roles, branch assignments and audit;
- protected local secret storage and key rotation;
- a documented recovery administrator flow;
- no remote heartbeat, tracking call or mandatory activation connection.

Optional OIDC federation can be added later, but disabling the internet or federation must not lock the local owner out of an offline installation.

## 8. Backup, restore and updates

- Local backup jobs write to customer-selected storage and report age/health.
- Backups must be encrypted, integrity checked and restorable without Otya services.
- Restore drills must verify database integrity, audit continuity, attachment references and posting sequence.
- Engine/Opoint package updates are downloaded and verified before maintenance; offline updates can use customer-controlled media.
- A production schema migration requires a verified backup, preview, explicit approval and a tested recovery path.
- Uninstall preserves customer data by default and requires a separate explicit data-retention decision.

## 9. Current implementation truth

Existing source currently has:
- one-company Opoint data model and multiple branch records;
- a D1-backed Opoint API in the current Otya-operated environment;
- Android Flutter app foundation;
- OWeb static Opoint workspace shell with `otya_ecosystem` and `customer_owned` profiles under development;
- an experimental Engine Rust core/CLI and limited SQLite key/value adapter.

Not yet complete:
- the long-running local Engine service/supervisor;
- Opoint running as an Engine distribution on a local host;
- PostgreSQL adapter and Opoint schema integration;
- local administrator/identity profile;
- offline Android cache/outbox and multi-device replay;
- cash/offline transaction integration tests and local authoritative API;
- secure OWeb BFF/login and live business screens;
- backup/restore, offline package signing and local updater;
- real store testing with internet physically disabled.

Do not market the current Android or OWeb starter as a fully offline POS product until these acceptance gates pass.

## 10. Release acceptance

An offline retail release is accepted only when:
1. a clean supported Linux host can be installed from verified packages with the network disabled;
2. the customer can bootstrap its local administrator and configure its company/branches;
3. Android and OWeb clients connect to the local Opoint API and enforce server-side authorization;
4. cash sales, stock movements, receipts, audit and shift close work offline;
5. concurrent tills preserve ledger, idempotency and inventory invariants;
6. provider workflows remain unavailable/unknown without external service proof;
7. app restart, host restart, low-disk, power loss and interrupted update tests pass;
8. backup and restore are demonstrated from customer-owned media;
9. no network call to Otya is required for local operation;
10. the existing Otya-operated Cloudflare/D1/OID environment remains unchanged by the offline release.
