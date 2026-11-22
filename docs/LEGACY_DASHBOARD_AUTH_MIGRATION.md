# OtyaPoint web dashboard — authentication and Cloudflare migration

**Current finding (22 November 2026):** The production OtyaPoint API is now Cloudflare-native: the private `opoint` Worker uses `opoint-prod-db` and the OID service binding. Workforce API PR #152 was merged into `main` on 18 November 2026 (merge commit `6b9615849c0f938c0d0c317ef389e053294ecbdd`), adding the staff directory, branch/work-area, provider-operator, invitation and membership lifecycle routes. The separate browser-dashboard migration is still incomplete: the root legacy dashboard continues to use Supabase Auth and Prisma, while the newer `dashboard/` application is configured only for `oid-staging` and `opoint-staging` and its rehearsal workflow builds an isolated temporary copy rather than deploying a production dashboard.

## Confirmed current implementation

- `middleware.ts` creates a Supabase server client, calls `auth.getUser()`, and redirects unauthenticated requests to `/login`.
- `lib/auth.ts` uses Supabase Auth and then resolves staff profile/role through Prisma.
- `app/login/actions.ts` signs in with the legacy email/password flow.
- `lib/supabase/server.ts` manages Supabase auth cookies.
- `lib/supabase/admin.ts` and `app/management/staff/actions.ts` use the Supabase admin client for staff invitations.
- The root package still depends on `@supabase/ssr` and `@supabase/supabase-js`, and the dashboard package build is part of the current verification workflow.
- Root `wrangler.toml` still targets the legacy `cloudflare-api/src/index.ts` Worker. It is **not** a Next.js deployment configuration.
- The canonical OtyaPoint API is `backend/src/index.mjs`, with the production config in `wrangler.toml` and isolated staging config in `wrangler.opoint-staging.toml`. Workforce API PR #152 is merged into `main`; the current release pipeline validates the mainline API, but the browser dashboard remains a separate release.
- The browser dashboard's `dashboard/cloudflare.config.ts` binds `OID` to `oid-staging` and `OPOINT_API` to `opoint-staging`. The checked-in `opoint-dashboard-vinext-rehearsal.yml` copies `dashboard/` to a temporary runner directory, runs `vinext init`, builds and type-checks it; it does not publish a Worker or attach a hostname. Staging invitation delivery remains fail-closed until the separate staging-only service token and matching isolated Auth route are provisioned.

Removing Supabase or Prisma today would break the existing dashboard login, server-side authorization and invitation paths. Migrate those flows end-to-end before removing the legacy dependencies.

## Target architecture

1. **One identity authority:** Otya ID is the only login/session authority. OtyaPoint stores company membership, staff roles, branch assignments and work-area permissions in its canonical D1 database.
2. **Server-only browser sessions:** the dashboard BFF holds short-lived access tokens and rotating refresh tokens in secure, HttpOnly, SameSite cookies. Prefer host-only `__Host-` cookie names with `Path=/`, `Secure`, and no `Domain` attribute. Do not reuse the legacy `.petersmartlink.com` cookie domain or expose tokens to localStorage/client page props.
3. **Session validation and revocation:** the BFF validates the Otya ID session server-side, refreshes through the Auth service binding, rotates refresh credentials, and supports logout/session revocation. Protect state-changing browser requests with origin/CSRF controls.
4. **Server-side tenant authorization:** the BFF obtains the authenticated user identity from Otya ID and calls the canonical OtyaPoint API. The API remains responsible for resolving the company membership, role, branch and work-area permissions. Never trust a browser-provided tenant or role.
5. **OtyaPoint-owned onboarding:** staff invitations, acceptance, activation, suspension and revocation go through OtyaPoint APIs. A verified current Otya ID email must match the invitation; acceptance creates a pending membership; an Owner/Admin must activate it.
6. **One employment source of truth:** remove Prisma/PostgreSQL staff-profile duplication only after the OtyaPoint D1 source of truth, any required backfill/reconciliation, audit history and recovery plan have been tested.

## Cloudflare dashboard runtime decision

The **legacy root dashboard** still uses Next.js 15.1 with the ordinary `next dev`, `next build` and `next start` scripts; its root `wrangler.toml` targets the legacy API Worker, not the dashboard. A separate `dashboard/` app now contains the OID/D1-oriented browser shell and a vinext Cloudflare configuration, but that configuration is explicitly staging-only. The rehearsal workflow is non-destructive and does not deploy the dashboard or change production hostnames.

Cloudflare's current Next.js guidance (updated 5 November 2026) recommends **vinext** as the default Next.js-on-Workers path, but explicitly labels vinext beta and instructs teams to run `npx vinext check` and review compatibility before adopting it. The non-destructive `vinext init` workflow keeps the normal Next.js toolchain available while testing the Workers path. See:
- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://developers.cloudflare.com/workers/static-assets/migration-guides/vercel-to-workers/nextjs/

Therefore, assess compatibility first on a separate branch. Keep `next dev`/`next build` intact during evaluation. Do not point the dashboard to production domains or attach production secrets during this migration. If the current dashboard uses features that do not pass vinext compatibility, evaluate the documented OpenNext adapter as a maintenance path and migrate later when compatible.

## Safe implementation order

- [x] Merge the canonical OtyaPoint workforce API (PR #152); keep the production API on the private `opoint` Worker behind OID.
- [ ] Provision a dedicated staging-only service token and staging Auth route; verify that staging email delivery cannot use production credentials.
- [ ] Run the non-destructive Next.js/vinext compatibility check and document unsupported features.
- [ ] Build the dashboard BFF/session routes on the chosen Cloudflare runtime. Use host-only cookies, refresh rotation, logout/revocation, no-store responses, origin/CSRF checks and server-only service bindings.
- [ ] Replace Supabase middleware, login actions, staff actions and server authorization with Otya ID + canonical OtyaPoint API calls.
- [ ] Add browser E2E tests for login/OTP, session refresh and rotation, logout/revocation, email-bound invitations, Owner/Admin activation rules, company/branch/work-area isolation and CSRF/origin rejection.
- [ ] Verify recovery/backups and staff membership reconciliation before removing Prisma staff-profile usage.
- [ ] Remove Supabase packages, environment variables, files and lockfile references only after a repository-wide import scan and all protected-route tests pass.

## Release boundaries

The API merge is complete and the Otya production Workers have been deployed through the OEnd release pipeline. The six public Otya hostnames route to OEnd; Opoint itself remains a private Worker called through the authenticated same-origin OID session gateway. The separate browser dashboard has not been promoted from its staging rehearsal, and Supabase/Prisma remain in the legacy root dashboard until the end-to-end cutover and staff E2E tests pass.

The production `opoint` Worker still has `PAYMENT_EXECUTION_ENABLED=false`, `PROVIDER_EXECUTION_ENABLED=false` and `AI_ENABLED=false`. No live payment or provider transaction has been executed. The daily D1 backup workflow now targets the five canonical production databases, but its export has not yet been certified: the dedicated `OTYA_D1_BACKUP_API_TOKEN` in GitHub is rejected by Cloudflare (error 9109). Replace that token and complete an export/read-back run, then perform a restore drill before calling recovery production-ready.
