# Atlas transition

Atlas is the private Otya company operations workspace, not a public customer app. OtyaHQ is the developer identity and Otya is the customer experience.

This first stage updates the Flutter client name and staff-facing text only. Keep the current package, storage, API routes, service names, credentials, membership checks, branch and financial permissions, and immutable data identifiers. Existing signed installations remain compatible; do not mint a second internal database or copy financial ledgers. Do not expose the company workspace through the customer surface.

Atlas now uses the shared approved Otya master artwork, not a separate Atlas logo. The native and browser source surfaces use the same mark, and generated Android builds use the Atlas display label while retaining the existing application ID. A signed production release and verified browser deployment are still required. Before production release, validate existing staff login, all branch roles, offline drafts, session revocation and reconciliation against the current service. Retain the last verified signed build for rollback.
