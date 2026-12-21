# Opoint product gap register and implementation roadmap

**Assessment date:** 23 November 2026  
**Scope:** Opoint's Otya-operated one-company deployment, with multiple branches/outlets and workforce; Uganda-first working assumption. Supersedes prior customer-owned distribution plans  
**Release posture:** production API is private; provider, payment and AI execution are disabled. This register is a build plan, not permission to activate regulated services.

## Scope correction — 22 December 2026

The company-only model is authoritative. This is a historical readiness assessment, not current deployment evidence. The OID, OPoint API and dashboard staging Workers now exist; their complete authenticated workflow and provider UAT still require evidence. Do not interpret any historical reference to tenant onboarding, independent customer hosting or multi-company expansion as current product scope.

## Executive assessment

Opoint already has a substantial backend foundation: company and branch records, workforce memberships and assignments, retail product and stock records, cash sessions, cash-only retail sales, a balanced double-entry journal, provider relationship/outlet/operator records, provider-balance observations, statement/message evidence records, receipts and security guards.

That foundation is not yet a complete commercial operating platform. The most important blockers are:

1. Opoint is deliberately a **single-company system**. The `companies_single_company_guard` and rejection of a second company are correct and must remain. The missing scale is operational: many branches, shops/outlets, tills, departments, provider accounts and workers under that one company.
2. The Otya ID workforce workspace and session bridge are in draft PR #166, not merged or deployed. The isolated OID staging, Opoint API staging and dashboard staging resources still need real provisioning and verification.
3. The main backend capabilities response explicitly disables agency operations, bill payments, airtime/data, EFRIS submissions and provider execution. It exposes read-only lists for agency operations and payment intents; these are not transaction-initiation APIs.
4. The current retail write path is cash-only. Card/mobile-money split tenders, full returns/refunds, fiscalisation and production-grade tax handling remain incomplete.
5. The repository now has a Flutter source foundation under `apps/client`, including Otya ID sign-in, company-membership loading and authentication/widget tests. However, the native Android platform runner, signed installable release package, full business screens, offline transaction workflows and peripheral/POS device integration are not yet release-ready. OWeb is the canonical browser client; do not ship a competing Flutter Web workspace.
6. Provider integrations are not production-certified. The old Quickteller Business and InterSwitch Marketplace Routing clients are sandbox-only, separate products and not wired into the current backend.

## 1. Gap register by priority

| Priority | Area | Current evidence | Missing / acceptance condition |
|---|---|---|---|
| P0 | Single-company, multi-branch operating model | The single-company database guard is intentional; branch listing exists but branch provisioning and full outlet/till rollout need completion | Keep the single-company guard; support many active/suspended branches and outlets, company-wide reporting, explicit branch assignments, branch-level devices, inventory and separate cash/provider tills; test branch isolation and primary-branch controls |
| P0 | Workforce onboarding | Backend membership/invitation/work assignment APIs exist; dashboard PR #166 is open draft | Merge/rebase on current main, provision isolated staging services, validate OID sessions, invite/accept/suspend/revoke staff, and verify each role/branch/work-area |
| P0 | Provider financial execution | Capability flags false; agency readiness is read-only; provider operators/outlets are configuration records | Complete provider adapters, initiation, status enquiry, callback inbox, idempotency, limits, reversals, statements and UAT per provider |
| P0 | Money separation | Cash drawer and provider float foundations, work areas and integrity triggers exist | Distinct agent float, merchant collection, biller, bank settlement and retail tender account mappings; enforce per-provider/outlet/drawer limits and reconciliation |
| P0 | Accounting close | Double-entry journal and cash/stock posting exist | Complete chart of accounts, journals, tax/fee/commission mapping, bank statements, AP/AR, adjustments, trial balance, income statement, balance sheet, cash flow and period close |
| P0 | Uganda legal/provider onboarding | Provider relationship fields exist; no evidence of actual provider contract or agent appointment in source | Verify legal entity/TIN/beneficial owner; secure written agent/merchant appointments; retain provider approvals, KYC, training, outlet evidence and expiry dates |
| P0 | Tax and fiscalisation | UGX support and tax fields; EFRIS submission disabled | Effective-dated tax rules; VAT status monitoring; EFRIS eligibility, invoices, credit/debit notes, stock mappings and offline queue/replay |
| P0 | Data protection | Customer/staff data and private files are modelled | Complete PDPO registration as applicable, privacy notices, controller/processor contracts, data inventory, retention, data-subject requests, cross-border assessment and breach plan |
| P0 | Production staging and restore | Private Workers and manual staging workflows are defined | Provision and independently verify staging OID/API/dashboard/D1/KV/R2/secrets; run restore rehearsal and exact-build acceptance before product cutover |
| P1 | Retail POS | Product/category/stock/supplier/purchase/sale/cash records and cash sale posting | Barcode/PLU, multiple tender, price lists, discount approvals, returns/refunds, exchanges, customer display, receipts, stocktake, lots/serials/expiry and hardware peripherals |
| P1 | Procurement and inventory | Suppliers, purchases, stock movements and locations are modelled | Purchase-order approvals, goods-received notes, supplier invoices, accounts payable, returns to supplier, landed cost, reorder automation and multi-warehouse/transfer workflows |
| P1 | Agency counter operations | Operator profile, training, SIM assignment, cash sessions and provider outlet setup exist | Cash-in/out flows, denomination-aware cash counts, float top-up/rebalance, teller handover, reversal/dispute, commission tables, provider statement match and float alarms |
| P1 | Customer care/disputes | Receipts and audit evidence foundations exist | Complaint case management, transaction tracing, provider escalation tickets, refund SLA, proof-of-payment request, case ownership and customer notifications |
| P1 | Workforce operations | Employees, positions, documents, assignments and invitations are modelled | Shift rosters, attendance, leave, training/recertification, onboarding/offboarding checklist, asset custody, payroll export/integration and access recertification |
| P1 | Android app and devices | Flutter source foundation exists at `apps/client` with OID sign-in, membership loading and tests; native runner/release packaging and full business workflows are incomplete | Generate and review the Android runner, complete secure device registration/app attestation, implement offline-safe drafts and server reconciliation, add push/printer/scanner/cash-drawer support, sign releases and validate crash diagnostics. OWeb is the canonical browser client |
| P1 | User interface consolidation | Root Next/Supabase app, a separate dashboard app and a Vinext workforce proposal coexist | Select one supported production UI and BFF/session contract; retire legacy pages only after data and workflow parity; avoid dual identity and duplicate APIs |
| P1 | Management reporting | Basic product/sales totals, lists, journal and reconciliation reads exist | Real branch/provider/till dashboards, daily close, margins, fees/commissions, ageing, tax reports, stock valuation and secure CSV/PDF exports |
| P1 | Support and operational resilience | Cloudflare logs, queues/workflows and email/push/Telegram channels are part of ecosystem design | Runbooks, on-call escalation, alert thresholds, provider status board, dead-letter queue, incident drills, RTO/RPO, restore certification and customer support service levels |
| P2 | Multi-currency/country | Current account creation seeds UGX, country UG and Africa/Kampala | Country configuration, currency minor-unit precision, timezone, numbering, localisation, tax packs, provider catalogues and legal approval per market |
| P2 | Internal operating divisions | Departments, job positions and branch modelling exist | Support divisions, regions, departments, cost centres and delegated management within the same company; do not create another company tenant |
| P2 | Business growth | Customer/product/vendor records exist | Loyalty, subscriptions, e-commerce/order capture, delivery, quotations, credit policies, recurring invoices and partner APIs after controls are stable |
| P2 | AI assistance | AI is explicitly disabled | Read-only scoped reporting assistant with prompt-injection protections, redaction, usage limits and human approvals; never authority to originate or confirm a payment |

## 2. Single-company, multi-branch architecture

Opoint is the internal business operating system for one company. The production database guard:

\`CREATE UNIQUE INDEX companies_single_company_guard ON companies ((1));\`

is intentional. Keep it. Do not remove or weaken migration 0011, and do not turn company creation into an open multi-tenant SaaS onboarding flow.

The operating hierarchy is:

- **One company/legal entity:** the authoritative employer, owner of its assets, provider relationships, financial books and tax records.
- **Divisions/regions/departments:** internal management structures and cost centres; they do not create separate companies or identity tenants.
- **Branches/outlets:** physical shops, agency locations, offices, warehouses and service centres owned by the same company.
- **Work areas:** Retail, Mobile Money, Finance, Stock, HR, Support and other internal duties.
- **Tills and accounts:** separate retail cash drawers, agent cash drawers, provider-specific e-money float accounts, merchant collection tills, biller accounts and bank settlement accounts.
- **People and assets:** one Otya ID identity per person, with Opoint memberships, roles, branch/work-area assignments, provider-specific grants, device/SIM custody and approval records.

Branch count is not company count. A cashier may work at one outlet; a manager may manage several branches; a finance officer may have company-wide read and reconciliation access without being permitted to initiate agency transactions. These scopes must be granted explicitly and checked on the server for every request.

The current GET /v1/branches discovery route is present, but the backend also references metadata columns (town_council, location_label, public_phone, is_primary) that were absent in the live production branches table at the 23 November 2026 read-only schema audit. Fix this with a tested forward-only migration before relying on that route. Add branch creation, suspension/closure, primary-branch transfer, outlet setup, inventory location setup, tills and assignment workflows. Never write a new company row for a branch.

Single-company release acceptance:
- Migration 0011 hash and the unique one-company guard remain unchanged.
- Multiple branches and many employees can be created and managed under the same company.
- There is at most one active primary branch; the primary branch cannot be closed until primary status has been transferred.
- All branch-scoped queries and mutations enforce assigned branch/work area and do not leak data across branches.
- Company-wide admin/finance views are available only to authorised roles and retain audit history.
- Provider agent float, merchant collection, physical cash drawer, biller, retail POS and bank settlement records are separate even when located at one address.
- Suspending/closing a branch revokes or suspends operating assignments and blocks new tills/sales/provider requests there; historical records remain queryable.

## 3. Uganda-first legal, tax and provider compliance work

### Legal entity and licensing

The restricted founder-only provisioning and company legal-profile workflow must record Otya's actual registered/trading entity, registration number, TIN, legal and trading names, business address, directors/beneficial owners and authorised signatories as applicable. Do not represent Otya Holdings Limited as incorporated until registration is confirmed.

For mobile-money agency activity, Opoint must record the licensed provider/principal, executed agency agreement, approved outlet/premises, allowed services, training/agent identifiers, limits, due-diligence evidence, approval dates and suspension/expiry. The National Payment Systems (Agents) Regulations place agent approval and appointment requirements on the licensee and require due diligence, an agency agreement and AML/CFT/operational controls. Do not let staff self-select an arbitrary "agent" status. If Otya intends to aggregate, route, hold or settle third-party funds in its own name, obtain a separate Ugandan legal and Bank of Uganda licensing assessment before designing or enabling that role.

Reference: https://media.ulii.org/media/legislation/128578/source_file/c4332b0eaca625fd/ug-act-si-2021-19-publication-document.pdf

### VAT and EFRIS configuration

Do not hard-code VAT thresholds or EFRIS eligibility into the app. Make them effective-dated, jurisdiction-specific tax configuration with an owner, source citation and last-reviewed date.

As of the current URA notice published 2 November 2026, the annual VAT registration threshold was increased to UGX 300,000,000 effective 1 July 2026; the same notice explains options for previously registered taxpayers below the new threshold. Older 2026 sources refer to UGX 250,000,000, so the latest URA notice and 2026/27 URA VAT guide must take precedence in the Uganda tax pack.

URA also states that VAT-registered businesses and non-VAT businesses operating in 12 designated sectors are required to use EFRIS, subject to applicable exclusions. EFRIS provides an offline mode; URA states generated information must be uploaded within five days after connectivity is restored. Opoint therefore needs an independent fiscalisation state, offline fiscal queue, duplicate-safe submission, acknowledgement/verification code and exception monitor. A payment success is not proof that a fiscal invoice was issued.

References:
- https://ura.go.ug/en/revised-value-added-tax-registration-threshold/
- https://ura.go.ug/storage/2026/11/VALUE-ADDED-TAX-FY-2026-27ENG-2.pdf
- https://ura.go.ug/en/efris/
- https://ura.go.ug/en/additional-taxpayers-required-to-use-efris/

The tax pack must also support the other applicable tax calculations and reporting (for example PAYE, withholding tax, excise where relevant, VAT returns and supplier tax evidence) based on verified applicability. Do not assume every small retailer is VAT-registered or every sale is subject to the same rate.

### Personal data protection

The Opoint operator is likely to process customer, employee, director, supplier and identity data. Complete a PDPO registration assessment for Otya's actual legal operator and its roles as controller and/or processor. Uganda's PDPO states that organisations collecting personal data must register; its portal supports controller, processor and collector registration. Design for privacy notices, purpose limitation, minimisation, DPO contact, retention schedule, rights requests, processor agreements, breach response, access logging and cross-border transfers before production onboarding.

References:
- https://pdpo.go.ug/
- https://doingbusiness.finance.go.ug/licensing/pdpo-data-protection-registration

### AML, fraud and consumer protection

Provider-specific AML/CFT requirements must be reflected in onboarding, training, transaction limits, monitoring, suspicious-activity escalation and record retention. Exact thresholds and KYC requirements must come from the licensed provider and applicable law, not invented defaults.

Also add customer fee disclosure before confirmation, clear receipts, dispute/reference retrieval, complaint tracking, reversal/refund rules, misdirected-payment handling, vulnerability/fraud escalation and customer communication templates. Make the customer-visible state unambiguous: initiated, pending, confirmed, failed, reversed or under investigation.

## 4. Architecture and product workstreams

### A. Single-company identity foundation

Deliver one-time founder-only provisioning and legal-profile verification, one company with multiple branches and staff assignments, OID SSO, secure same-origin BFF, staff invitations, approval, suspension, role changes and access recertification. OID authenticates identity; Opoint owns company membership and permissions. No public company signup, company switching or second company.

### B. Finance, provider and reconciliation foundation

Complete immutable payment intents and attempts; provider adapters; callback inbox/signature verification; outbox and queue retry; status enquiry; manual review; refund/reversal; account/till purpose mapping; provider statement import/matching; settlement batches; bank reconciliation; cash/float counts; ledger reports and month-end close. Each provider adapter has an independent sandbox contract suite and separate production credentials.

### C. Retail and inventory

Complete POS terminal/cashier assignment; pricing and tax snapshots; multiple tender; card/mobile-money terminal reference capture; barcode/SKU; multi-unit inventory; goods received; stock transfer/count/wastage; serial/lot/batch/expiry when required; supplier returns; price overrides and discount approval; refunds/exchanges/credit notes; EFRIS fiscal receipt workflow; printer/scanner/cash-drawer pairing.

### D. HR/workforce and devices

Finish staff onboarding, job positions, contracts and private documents, work-area/branch assignment, shifts, attendance, leave, training, device/SIM custody, suspension/offboarding and access removal. Device registration, encrypted local storage, app attestation, session revocation and remote data wipe must be available for managed company devices. Payroll must be a distinct permission and workflow; do not mix salary data into retail or agent-operator screens.

### E. Business administration and reporting

Add expense approvals, supplier bills, accounts payable, receivables/credit policy, bank accounts, budgets, cash flow, inventory valuation, P&L, balance sheet, trial balance, tax reports, branch/provider/till comparisons, audit exports and period-close controls. Journal branch attribution is being introduced through migration 0014: only sale and opening-stock journals with exact source-to-branch links are backfilled; company-level or unmapped entries remain explicitly unassigned and are excluded from branch reports with a visible count. Map every future source type before certifying branch P&L or trial balance. Maintain role-specific dashboards rather than showing all company financial data to every employee.

### F. Mobile and offline operation

The mobile app uses the OID identity and Opoint API contracts for the existing Otya profile. Android and OWeb use the same Otya Opoint API and OID-backed identity; private company authorization remains server-side. No customer-owned or alternate local identity deployment is in scope. Store only encrypted, expiring offline drafts and device-bound idempotency metadata. Never allow offline agent cash-out, agency cash-in, float edits, payment success claims or settlement. Provide reliable sync-conflict handling, secure notifications, printer/scanner support, accessible UI and supported Android-device testing.

### G. Security and resilience

Add tenant-isolation and abuse testing, rate limits, credential rotation, dependency/SBOM scans, secure webhook secrets, log redaction, data retention/deletion jobs, queue dead-letter handling, provider circuit breakers, backup export and restore drills, incident response, audit retention and support access controls. Monitor provider callback lag, unknown transaction age, settlement delay, low/stale float, cash variance, failed EFRIS submissions and expired agreements/credentials.

## 5. Recommended delivery order

| Stage | Scope | Exit gate |
|---|---|---|
| 0 — Legal/entity readiness | Confirm launch jurisdiction; Otya's legal operator, TIN, signatories, PDPO, provider contract/agent appointment and tax classification | Documentary checklist approved; no assumption of provider or regulatory permission |
| 1 — Single-company and identity | Preserve the single-company guard, OID workspace/SSO, branch roles, invitation approvals, and role/work-area authorization | The second-company insert and public signup fail; multiple branches and staff work with positive/negative authorization tests |
| 2 — Retail operations | POS terminal/till, inventory/procurement, cash sessions, split tender, refunds/returns and tax snapshots | Complete retail lifecycle tests, cash close and stock reconciliation |
| 3 — Agency and providers | One provider/product at a time; sandbox adapter, callback, status enquiry, limits, float, reversals, reconciliation and UAT | Provider written approval, zero unexplained test variance and explicit owner activation |
| 4 — Accounting/tax/compliance | General ledger, bank reconciliation, EFRIS/tax pack, complaints, retention and compliance reports | Finance and tax review, fiscal evidence and close reports reconcile |
| 5 — Mobile and workforce scale | Flutter app, device management, shifts, HR, notifications, safe offline drafts and multi-branch management | Device acceptance, app security review and role/branch acceptance |
| 6 — Enterprise scale | Approved internal divisions, additional branches, APIs, support operations, DR and analytics | Per-country compliance certification and tested RTO/RPO |

## 6. Current deployment and repository notes

- Current Opoint production Worker is private and the Wrangler flags disable payment, provider and AI execution.
- Current capabilities endpoint says agency operations, bills, airtime/data and EFRIS submission are disabled.
- Agency and payment intent list endpoints are read-only. Do not mistake them for initiation or reconciliation completion.
- The current retail write path accepts cash only.
- The single-company guard is intentional and must remain. Do not remove it to make company signup or branch creation work.
- PR #166 contains the proposed Otya ID workforce workspace and a staging dashboard/API isolation approach; it remains draft. It must be brought up to date with current main and pass exact-head validation.
- PR #170 documents the agency/retail/provider operating model; it is documentation-only and is not a deployment.

## 7. Immediate next engineering actions

1. Preserve PR #170 as the operating standard and corrected single-company roadmap; merge only after its checks and review are green.
2. Reconcile PR #166 against current main; do not deploy until the private OID/API/dashboard staging services and data stores are provisioned and verified.
3. Add the missing branch metadata migration and branch-provisioning API while preserving the one-company guard.
4. Build one provider adapter test harness and callback inbox without production credentials; start with an agreed provider sandbox contract.
5. Complete the retail tender/refund/tax lifecycle without enabling provider execution.
6. Add a versioned Uganda tax/PDPO/provider-compliance pack with current official references and renewal/expiry alerts.
7. Build the Flutter mobile app as a dedicated client, not a second financial backend.
8. Complete backup/restore and incident-response evidence before any financial pilot.

The rule for every stage is the same: keep provider and payment execution disabled until that stage has a reviewed design, automated tests, provider/legal evidence and an explicit production authorization.
