# Atlas web-only transition

**Decision: 2026-12-22.** Atlas is the private browser workspace for Otya's own company. Otya Client is the only new APK product. No Atlas APK build, signing, publication or new mobile release is in scope.

The existing OPoint API, company membership, permissions, routes, service names, schema, immutable identifiers and historical records stay intact. Retain legacy Flutter source and verified signed installations solely for recovery during migration; routine CI validates retained source without producing APKs. Do not build a competing Flutter Web product. No new company setup is introduced.

The browser workspace uses OID-backed host-only HttpOnly sessions and server-side authorization, with private service bindings to OPoint. Confirm responsive operation, staff invitations and roles, finance/reconciliation, offline or uncertain drafts, session revocation, accessibility and authenticated browser deployment before retiring recovery access. Move owner O capabilities to an independently authorized owner-only Atlas workspace; no owner permissions flow to regular Atlas members or public customers.

Otya Client must communicate through the shared OEnd versioned gateway, receiving only customer-authorized records, and must not reuse the former media or Atlas package IDs. See the [canonical architecture](https://github.com/OtyaHQ/OEnd/blob/main/docs/architecture/OTYA_SINGLE_BRAND_AND_CONSOLIDATION.md).
