# Phone acceptance — Atlas Web

Atlas Web is the private staff application. The owner must be able to exercise it from an ordinary Android browser, without USB forwarding, a computer, or developer tools. Otya Client remains the separate customer application.

## Known deployment boundary (24 December 2026)

The historical `opoint.otya.site` address was not attached to a Worker in the inspected Cloudflare domain inventory and did not load. The deployed private dashboard staging Worker binds to isolated OID and Atlas staging Workers. Neither public staging ingress nor real staging OTP delivery is configured. OID's inspected staging source deliberately rejects login OTP and signup routes; Atlas staging source allows only limited identity/health reads. Do not represent these as a usable remote test application.

## Required before distributing a real staging address

- Establish an HTTPS, access-restricted test hostname through the approved deployment workflow. Keep the private identity and API Workers unexposed. Verify the exact dashboard build and service bindings.
- Implement and verify the staging identity flow for an explicitly invited tester, with scoped test-only email transport and server-side secret handling. Do not reuse production password, JWT, database or provider credentials. Do not weaken authentication or publish fixture OTPs. Make registration and sign-in behavior clear.
- Seed only synthetic company, branches, roles, and operational records; retain full server-side role and tenant authorization. Keep real payments/MTN/Airtel/Quickteller and financial settlement disabled.
- Verify real phone access, OTP receipt/verification, session renewal, company invitation, authorized and unauthorized roles, management navigation, inventory, receipts, reconciliation, and error recovery on mobile. Test slow 4G, reload, and sign-out; prove no production data was changed.
- An automated smoke rehearsal is not acceptance unless the owner can independently use the delivered URL. Do not publish a placeholder or use production as a substitute for staging.
