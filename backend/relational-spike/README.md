# Opoint relational database adapter spike

This is a test-only, no-production-change experiment. It is not imported by the JavaScript Worker, Python Worker, Opoint API routes or Engine runtime.

## What it proves

The same small relational contract suite is executed against:
- in-memory SQLite, using Python's standard library;
- a real PostgreSQL service in CI, using the pinned Psycopg 3 driver.

The suite checks parameterized company-scoped reads, company-scoped idempotency uniqueness, integer amount constraints, foreign keys, atomic rollback across a sale and journal writes, and a balanced journal fixture.

The test tables are temporary and use the opoint_spike_ prefix. They are created only in the test connection and disappear when the connection closes. No Opoint migrations, production schema, D1 resource or customer data are read or changed.

## Run locally

SQLite tests run with Python 3.10 or newer:

    python3 -m unittest discover -s backend/relational-spike/tests -v

To also run PostgreSQL tests, create an isolated virtual environment, install the pinned test dependency and set OPOINT_POSTGRES_TEST_DSN to a disposable PostgreSQL database:

    python3 -m venv .venv-opoint-db-spike
    .venv-opoint-db-spike/bin/python -m pip install -r backend/relational-spike/requirements.txt
    export OPOINT_POSTGRES_TEST_DSN=postgresql://test_user:test_password@127.0.0.1:5432/opoint_test
    OPOINT_REQUIRE_POSTGRES=1 .venv-opoint-db-spike/bin/python -m unittest discover -s backend/relational-spike/tests -v

Use only a disposable local database. The suite does not create or migrate application-owned schemas.

## Explicit non-goals

This spike is not an Opoint PostgreSQL adapter, does not translate D1 SQL, does not run Opoint migrations, does not provide connection pooling or secret storage, and does not certify production or offline retail. The production JavaScript Worker remains D1-only.
