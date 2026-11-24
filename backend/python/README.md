# Opoint Python Worker — staged parity

This package begins the incremental Python migration without changing the existing production JavaScript Worker.

## Scope

The first Python slice mirrors only two low-risk contracts from `backend/src/index.mjs`:

- `GET /health`: read-only D1 schema readiness over required tables, guards and migrations.
- `GET /v1/capabilities`: the current product capability flags.

It has no financial write routes, provider execution, staff authorization shortcuts, production secrets or public hostname. The existing JavaScript Worker remains authoritative.

## Local development

Requires Python 3.13+, `uv`, Node.js and Wrangler with Python Workers support.

```sh
cd backend/python
uv sync --group dev
npx wrangler@4.159.0 d1 migrations apply opoint-python-local-db --local --config wrangler.local.toml
uv run pywrangler dev --config wrangler.local.toml
```

The local Wrangler config uses an all-zero local-only D1 ID and points to the existing schema migration files. It does not contain a Cloudflare production database ID, Worker route, custom domain or deployment secret.

Run the contract suite:

```sh
python3 -m unittest discover -s tests -v
```

## Parity and migration gate

Before the Python slice can be deployed to an isolated staging service:

1. Provision a separate staging D1 and Otya ID staging Worker; neither exists in the current Cloudflare account inventory.
2. Run the full schema migration against that isolated D1 and verify its migration ledger.
3. Use the current OPoint health contract tests against the real staging schema.
4. Compare the Python and JavaScript responses byte-for-byte for the two routes.
5. Only then consider a controlled staging deployment. Do not attach a production hostname or redirect production traffic as part of this package.

The Python implementation must not become authoritative for company data or financial operations until endpoint-by-endpoint authorization, idempotency, ledger and provider contract tests pass.
