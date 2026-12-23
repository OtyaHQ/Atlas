# Atlas transition — private web only

Atlas is the private, staff-only Otya operations workspace. Otya Client is the sole supported customer APK. Atlas has no new Android build or distribution; the former Flutter staff prototype and its build workflow are retired from active source. Git history preserves the prior implementation and installed/previous signed builds are not remotely modified or deleted.

Keep the existing OPoint service identity, OID authentication, membership, branch scope, finance permissions, immutable records and recovery boundaries. Do not expose staff workspace functionality to customer accounts. Verify the private browser deployment, existing staff sign-in, branch roles, session revocation and reconciliation before production cutover; retain a verified rollback path.

O AI is shared contextual assistance, authorized per role and action; no staff or customer receives owner privileges. Atlas does not create a customer wallet. Provider float and company cash are private operating records, separate from customer receipts and personal wallet activity.
