# Atlas backend

The private company-operations backend for **Atlas**. It owns retail, inventory, workforce, cash-session, financial-ledger and mobile-money agency records for the Otya business. Atlas is the private workspace product name; existing resource and API identifiers remain unchanged. It is not a claim that the parent company is legally incorporated.

## Production runtime

| Component | Canonical identity |
|---|---|
| Product API Worker | `opoint` |
| Worker exposure | Private; no `workers.dev` hostname or public API route |
| D1 schema/database | `opoint-prod-db` |
| Shared identity | Otya ID through the production `oid` service binding |
| Source repository | `OtyaHQ/Atlas-Otya` |

The source schema has a reviewed forward-migration chain through `0013_company_governance_compliance.sql`. This branch adds `0014_journal_branch_scope.sql`; it is not applied by source deployment and must pass the approved backup, isolated-staging and explicit production-migration process. The live production migration ledger must be read back before reporting a migration as applied. No sample company, fake staff, imaginary float, sales or provider transactions are inserted.

## Implemented capabilities

- Company and branch registration, products, suppliers, inventory and stock movements.
- Retail cash sales, receipts, cash sessions and branch-scoped operational access.
- Integer whole-shilling UGX amounts and balanced double-entry ledger invariants.
- Cash drawer and provider-float separation, provider outlet relationships and operator access.
- Staff memberships, work assignments and one-use invitations.
- Provider-message parsing as candidate evidence only; provider status stays UNKNOWN until independently verified.
- Provider execution, payment execution and AI remain disabled.

## Identity and permissions

OID authenticates the person. Atlas resolves the authenticated identity to an active company membership and enforces role, branch and work-area scope on the server. Browser-supplied roles and employee identifiers are not authoritative. No duplicate Atlas identity database is created.

## Provider boundaries

Quickteller Business and InterSwitch Marketplace Routing are separate products. Airtel Money and MTN MoMo are distinct operator integrations. This backend does not mark a transaction successful from an SMS, notification or timeout. A pending/unknown outcome requires trusted provider status or reconciliation.

Live payment/provider execution remains disabled until production credentials, provider contracts, webhook verification, idempotency, reconciliation and legal/operational approval are completed.

## Verification

```sh
npm --prefix backend run check
npm --prefix backend test
npm --prefix backend run verify:schema
```

The private Worker can be deployed without exposing a public endpoint. Atlas's company onboarding and browser session bridge must pass their acceptance checks before the OEnd gateway exposes it to the owner dashboard.

## Company governance and compliance register

The private backend also provides an owner/admin-scoped company legal profile, confidential governance-document register and statutory-obligation register. These records are metadata linked to Atlas's existing private file store; files are not made public and the API does not return object keys or file contents.

- Legal, URA and PDPO registration states default to **UNVERIFIED**. Setting a registration to REGISTERED requires a same-company document of the correct type that has been independently reviewed and marked VERIFIED.
- A document uploader cannot verify their own upload. Verification requires a different active company reviewer in an Owner, Admin or Auditor role.
- Compliance obligations default to applicability UNVERIFIED. The system does not assume that a tax, employment or regulatory duty applies to the company until an authorised owner confirms applicability.
- An obligation cannot be marked FILED without a verified evidence document. Filing history and governance events are append-only.
- Templates are reminders and source links, not legal determinations. The owner must verify current applicability, statutory position and actual filing status with the relevant authority or qualified adviser.

Routes are available under `/v1/governance/`: `summary`, `legal-profile`, `documents`, `obligation-templates`, `obligations`, and obligation event history. All data remains company-scoped and uses the authenticated OID identity plus the active Atlas membership.

The forward-only migration `0013_company_governance_compliance.sql` adds governance controls. The proposed `0014_journal_branch_scope.sql` adds optional journal branch attribution, backfills only retail-sale and opening-stock entries with unambiguous source records, and enforces same-company branch ownership on insert/update while blocking deletion of branches still referenced by journal history. Both require a verified backup, isolated staging rehearsal and explicit production migration authorization; code deployment alone does not apply them.

## Employee lifecycle and HR controls

The authenticated Atlas company backend exposes owner/admin-only HR routes under `/v1/hr/` for the existing enterprise schema: employee profile summary and directory, department/position/branch reference data, preboarding profile creation, employment-status transitions, branch/department/position assignments and confidential employee-document links.

- Staff membership and employment are separate records. Creating a staff invitation does not automatically create an employee record; a company Owner/Admin must explicitly create a preboarding profile.
- Employment status starts at PREBOARDING. Activation requires a hire date and an active Atlas membership.
- ON_LEAVE suspends employee work assignments without automatically revoking the person's Otya account. SUSPENDED employment suspends Atlas membership access; termination revokes membership access and ends active assignments in the same database batch. Owner membership termination requires a separate ownership-transfer process.
- Returning from leave/suspension does not silently reactivate operational assignments. Access and work assignments require their own authorised review.
- HR APIs are limited to Owner/Admin because employee records are confidential. They do not store national ID values, personal bank credentials, provider PINs or unnecessary medical data. Employee document references must point to existing private company files.

Employment, leave, termination, assignment and document changes are recorded in the company audit log. This operational module is not a substitute for employment contracts, lawful HR practices, PAYE or NSSF compliance.

## Finance and accounting oversight

The Owner, Admin, Accountant and Auditor roles can use read-only finance endpoints under `/v1/finance/`. The `overview` endpoint aggregates the existing company ledger, expense, supplier, purchase-order, cash-session, reconciliation, payment-intent, commission and sales records. The `records` endpoint provides bounded lists of individual expense, purchase, reconciliation, journal, payment, cash-session or supplier records.

- Finance data is company-scoped; branch-assigned accountants and auditors use their assigned branch for branch-attributed operational and journal records. Company-wide finance roles may select an active branch. Query and header branch selectors must agree when both are supplied. Company-level/unassigned journal entries are excluded from a branch view and counted in its scope metadata. Supplier directory records remain company-wide; this is a separate explicit scope.
- Payment reference values are not returned by finance record lists; only a flag states whether provider/external references exist.
- Posted journal balances are displayed from the existing journal-entry balance view. The journal stores optional branch attribution; unresolved company-level entries are never assigned to a branch by inference. The finance module does not create or alter journal entries.
- This is reporting and oversight, not a substitute for double-entry source records, bank statements, formal monthly close, tax returns or professional accounting review.
- The API is read-only. Expense, purchase, payment and reconciliation mutations remain governed by their existing operational services.

## Portable recovery rehearsal

See [private HTTP recovery rehearsal](../docs/architecture/PRIVATE_HTTP_REHEARSAL.md). This is a company-only synthetic rehearsal, not production deployment.
