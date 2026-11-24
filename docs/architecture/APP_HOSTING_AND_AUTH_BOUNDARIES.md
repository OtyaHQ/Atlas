# Opoint application hosting and identity boundaries

## Application origin

The Opoint staff and management workspace uses https://opoint.otya.site. The corporate Otya website remains https://otya.site. Public Opoint physical-shop information stays on https://otya.site/shop; the existing /opoint redirect to /shop must not be repurposed.

The Flutter app is built from apps/client for Android and Web. Android Opoint sign-in uses the person's public Otya ID (`3id` plus five digits) and password through the shared OID API at `api.otya.site/v1/auth`; existing `2IS########` IDs remain transitional aliases. The same OID account is used by Omy; Omy's public media name is profile data, not a second login. Tokens are held in Android Keystore-backed secure storage. The client then loads active and pending company memberships from `api.otya.site/v1/opoint/me*`. The Web build currently displays a secure-session pending screen. It must not persist access or refresh tokens in browser storage; enable sign-in only after the OEnd host-only BFF and CSRF/Origin checks are deployed and tested. Do not attach the public hostname until the static asset route, browser BFF and staging checks are complete.

## User and company access

OID authenticates a person once across Otya products. OPoint decides whether that person belongs to a company, which branches they can access, what their role permits and whether they may perform a financial action. Omy profile names and Opoint company memberships are separate product profiles attached to the same OID account.

A person can hold an Otya ID and still have no OPoint company membership. The Android client shows a safe no-company or pending-membership screen with no business data. A signed-in user with a verified OID email can redeem the 64-character, email-bound staff invitation at `/v1/staff/invitations/accept`. Redemption creates a pending membership only; an Owner/Admin must activate it before the workspace becomes available. Company IDs, branch IDs, role claims and permissions supplied by the client are never trusted without server-side resolution.

Do not use Cloudflare Access for the general OPoint workspace because OPoint serves staff of external customer companies. Cloudflare Access is reserved for internal owner/admin surfaces.

## Browser session rules

- Use a host-only session for opoint.otya.site; do not set Domain=.otya.site.
- Prefer __Host-prefixed cookie names with Secure, HttpOnly, Path=/ and no Domain attribute.
- SameSite=Lax is the baseline; use an explicit CSRF token and exact Origin validation for mutations.
- Never store long-lived refresh tokens in localStorage, sessionStorage or IndexedDB.
- Keep browser sessions separate from Omy consumer web sessions and Space account sessions.
- Keep API responses and authenticated HTML private/no-store. Never let shared CDN caching serve company responses.
- Clear session cookies on logout, revocation, company security lock or confirmed credential compromise.

The existing OEnd OPoint browser BFF is only a starting implementation reference. It currently uses a broad `.otya.site` cookie domain; do not reuse that cookie scope on `opoint.otya.site`. Implement and test a host-only `__Host-` session with login, refresh, logout/revocation, CSRF and exact Origin validation before enabling Flutter Web sign-in.

## Financial and offline safety

- UGX amounts remain integer whole-shilling values.
- Financial posting is server-authoritative and uses atomic balanced journal entries, idempotency keys and append-only reversals.
- The browser and Android clients may cache approved read-only information and queue local drafts.
- Every queued operation is shown as pending sync until the server accepts it.
- No mobile-money/bill payments, provider-float movement, refund or approval may be executed offline.
- Never let an offline draft silently overwrite the server ledger or inventory.

## Release boundary

OPoint owns Flutter source, Dart tests, Android packaging, Web assets and the OPoint API contract. OEnd owns the API/session gateway and private service-binding integration. OID owns identity. OWeb owns the corporate website. No production domain, Worker, D1, R2 or session configuration is changed by this app foundation.
