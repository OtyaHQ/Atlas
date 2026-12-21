# OPoint Web consolidation — staging candidate

Decision: keep the public Otya website and Otya Space separate from authenticated staff operations. Use the root OPoint `app/workspace` browser client as the single canonical candidate. Its existing private staging workflow already uses the OID and OPoint API service bindings; the older OEnd OWeb and OPoint dashboard are parity references, not additional destinations to publish.

| Existing workflow | Staging candidate |
| --- | --- |
| OID email OTP and company membership | Existing root workspace; preserved |
| Branches, personal work assignments, staff invitations and access management | Existing root workspace; selected-company display tightened |
| OWeb product catalog | Migrated as an existing read-only view |
| OPoint dashboard finance oversight and finance records | Shared existing panel, read-only; active authorized company and server-side roles required |
| First-owner setup, legal profile and activation readiness | Existing root workspace; preserved |
| Full HR, governance and compliance operation panels | Not yet migrated; retain the existing implementation for parity review |
| Legacy password dashboard, existing POS/mobile workflows | Unchanged; evaluate parity and migration before any deprecation |

## Release gate

- Review the PR and pass existing build, contracts and regression tests.
- Deploy only the existing root workspace to authorized private staging under the established manual workflow.
- Exercise OID OTP/MFA, invitations, first-owner case, distinct roles, company switching, product list, all seven finance record types, empty/unavailable data, and mobile viewport with synthetic accounts and data. Verify backend branch and company restrictions independently.
- Keep both older source trees until HR/governance, auth and product parity are explicitly signed off.
- Only after staging approval choose the canonical staff origin, update Otya Space's launch link, route legacy entry points, and verify rollback. Do not change production DNS, Workers routes or session scope in this PR.

No new provider access, finance mutation, payment execution, public sign-up, or new deployed service is introduced. Finance remains authoritative in the existing OPoint API.
