# Atlas transition

Atlas is the private Otya company operations workspace, not a public customer app. OtyaHQ is the developer identity and Otya is the customer experience.

This first stage updates the Flutter client name and staff-facing text only. Keep the current package, storage, API routes, service names, credentials, membership checks, branch and financial permissions, and immutable data identifiers. Existing signed installations remain compatible; do not mint a second internal database or copy financial ledgers. Do not expose the company workspace through the customer surface.

The existing approved brand artwork and generic storefront icons remain unchanged during this stage. A permanent Atlas-specific identity, Android launcher display name and coordinated browser workspace branding require a separate verified rollout. Before production release, validate existing staff login, all branch roles, offline drafts, session revocation and reconciliation against the current service. Retain the last verified signed build for rollback.
