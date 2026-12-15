# Opoint API private deployment

The production D1 database is prepared through migration `0009_agency_cash_float_book.sql`. The dedicated API Worker is still a separate deployment from the database and the dashboard.

## Release workflow

The repository now includes `.github/workflows/deploy-api.yml`. It is a **manual-only** GitHub Actions workflow. Start it from the protected `main` branch in **Actions → Deploy Opoint private API**. The validation job runs the D1 schema checks, API authorization and agency tests, Quickteller tests, local-runtime checks, TypeScript, lint, dashboard build and a Wrangler dry run. The deploy job runs only when the workflow input is explicitly set to `DEPLOY`.

The deploy job targets the `production` GitHub Environment. Configure that environment with required reviewers (at least one owner-controlled reviewer), deployment branch restriction to `main`, and no unnecessary bypass permissions. A workflow input is not a substitute for environment protection. The workflow uses the verified Otya Cloudflare account ID as its default; an environment-level `CLOUDFLARE_ACCOUNT_ID` variable may override it when deliberately targeting another account. The `CLOUDFLARE_API_TOKEN` secret remains required. Before Wrangler runs, the workflow checks that the token is active without printing or exposing its value.

The workflow deploys only the private Worker from the checked-in `wrangler.toml`. It does not apply D1 migrations, create DNS/custom routes, enable the `workers.dev` subdomain, enable payment-provider writes, or publish the dashboard. Do not run it from an unreviewed branch.

The root `wrangler.toml` keeps `workers_dev = false`, exposes no public route, and binds the Opoint D1 database, the OID service, the invitation/phone Secrets Store entries and the Quickteller Secrets Store entries scoped only to this Worker. It does not apply remote migrations, alter DNS, enable a public endpoint, or enable payment-provider writes. The Quickteller bindings support an owner-only sandbox OAuth diagnostic; they do not enable checkout or money movement.

### First-owner provisioning gate

The canonical `backend/src/index.mjs` company-creation route now requires the verified OID subject to match `OTYAPOINT_BOOTSTRAP_OWNER_ID`. A missing or mismatched binding returns `403 owner_bootstrap_not_authorized` before any D1 query. The dashboard cannot override this check.

Before the first company is created, verify the founder's exact OID `user_id` out-of-band, then add a Cloudflare Secrets Store secret named `OTYAPOINT_BOOTSTRAP_OWNER_ID` and bind it to the `opoint` Worker using the existing Otya account Secrets Store. Add the following binding to `wrangler.toml` only after the secret exists:

```toml
[[secrets_store_secrets]]
binding = "OTYAPOINT_BOOTSTRAP_OWNER_ID"
store_id = "a1df6b906c6e4c1da6e7687330ea0f9c"
secret_name = "OTYAPOINT_BOOTSTRAP_OWNER_ID"
```

The subject value must come from OID, not a supplied email or GitHub identity. Keep it out of source, GitHub Actions logs and browser code. The current production manifest intentionally does not bind this value, so first-owner provisioning remains fail-closed until the owner identity has been confirmed and the binding has been deliberately provisioned. Retain the binding after the first successful company creation: this allows a network retry with the original idempotency key to replay the recorded result, while the single-company guard prevents a second company from being created. The value is an OID subject allowlist, not a reusable access token. No D1 migration is required for this authorization gate.

## Required GitHub Actions credentials

Configure this as an **environment-level secret** under **Opoint → Settings → Environments → production**:

- Secret `CLOUDFLARE_API_TOKEN`: a dedicated, narrowly scoped Cloudflare API token for this repository's private Worker deployment. Grant only the permissions required by Wrangler: Workers Scripts Write, D1 Read for the configured binding, and Account Secrets Store Edit so Wrangler can resolve the configured Secrets Store bindings.

The Otya Cloudflare account ID is already the workflow default and is not a secret. An environment-level `CLOUDFLARE_ACCOUNT_ID` variable is optional and overrides that default only when intentionally deploying to another account.

Do not reuse Quickteller credentials as a deployment token. Do not paste the Cloudflare API token into chat, source code, build variables or logs. The separate `OTYAPOINT_BOOTSTRAP_SECRET`, `OTYAPOINT_INVITE_SERVICE_TOKEN` and Quickteller values remain in Cloudflare Secrets Store and are bound only to the Workers that need them; they are not GitHub Actions deployment credentials.

## Verified live Worker baseline (2026-11-10)

Cloudflare account inspection confirmed an existing published `opoint` deployment, four Quickteller Secrets Store bindings, the D1 binding and the private OEnd identity service binding. The Worker has `workers_dev = false`, its `workers.dev` subdomain is disabled, and no custom route was attached at inspection time. A published private Worker is not an externally reachable dashboard or public API.

## After the Worker deploys

The Worker remains private. The next release unit is to deploy the Opoint dashboard in a verified Cloudflare runtime, bind it to `opoint` and `oend-identity`, and implement a same-origin session BFF with secure HttpOnly cookies, CSRF/origin checks, refresh rotation and logout revocation. Do not expose the API directly to browsers or put bearer tokens in local storage.

The existing dashboard still has legacy Supabase and Prisma paths. Keep those dependencies and routes intact until the replacement session and API integration has passed end-to-end browser tests and business data has been reconciled.

Provider execution, EFRIS submissions and real-money actions remain disabled. They need their own approved credentials, provider status/callback verification, idempotency, settlement and reconciliation release gates.
