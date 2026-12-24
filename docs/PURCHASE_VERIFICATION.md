# Atlas purchase verification
Staff can select an active, authorized branch, browse the latest 100 sales, and inspect an exact Otya receipt reference. The lookup reads the original sale, item snapshots, allocated payment, posted journal, receipt issuance status and reversal flags in one SQLite query. No customer phone, screenshot, buying price, customer name or payment credential is returned. A linked customer is indicated but their identity is not disclosed. The customer can be anonymous for cash sales.

## Meaning of status
- CASH_RECORDED: completed sale with one matching successful cash allocation and posted journal; independently reconcile actual notes with the cash drawer.
- ELECTRONIC_REVIEW: recorded successful electronic allocation and posted journal, but not evidence of independent provider receipt. The merchant-specific posting/settlement integration is not activated.
- NOT_CONFIRMED: no confirmed completed sale/payment.
- RECORD_REVIEW: completed sale with incomplete or inconsistent records.
- REVERSAL_REVIEW: refund, reversal or void; do not infer availability of funds or goods entitlement.
Receipt issuance is independent. Payment record, funds settlement, and physical handover are different events. None of these statuses authorizes a second handover.

## Operational boundaries and next work
Product SKU and historical sale-line quantity identify ordinary goods. A uniquely serialized product requires explicit per-unit identifier capture and stock/return matching in a later migration. An unlabelled indistinguishable item cannot be conclusively identified as the specific physical unit sold. Add a handover record with branch, actor, quantity and idempotency, plus atomic return handling, before automatic release/collection.
Electronic collections require separately entitled merchant credentials, independently trusted status verification, unique provider reference, amount/currency/merchant match, atomic posting, settlement and reconciliation. Do not introduce mobile-money agency API execution or lending. The Otya Client must use its own authenticated receipt view, not these staff endpoints. No public receipt lookup or payment mutation is introduced.
This portable read-only endpoint uses the existing canonical schema and also runs under the private SQLite rehearsal host. No new cloud resources, provider dependencies, database, secrets or migration needed.
