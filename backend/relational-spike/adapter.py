from __future__ import annotations

from contextlib import contextmanager
import os
import sqlite3
from collections.abc import Iterator
from typing import Any


class SQLiteAdapter:
    """In-memory SQL adapter used only by the relational contract spike."""

    placeholder = "?"
    integrity_error = sqlite3.IntegrityError

    def __init__(self) -> None:
        self.connection = sqlite3.connect(":memory:", isolation_level=None)
        self.connection.execute("PRAGMA foreign_keys = ON")

    def execute(self, statement: str, parameters: tuple[Any, ...] = ()) -> Any:
        return self.connection.execute(statement, parameters)

    @contextmanager
    def transaction(self) -> Iterator[SQLiteAdapter]:
        self.connection.execute("BEGIN IMMEDIATE")
        try:
            yield self
            self.connection.commit()
        except BaseException:
            self.connection.rollback()
            raise

    def server_version(self) -> str:
        return str(self.execute("SELECT sqlite_version()").fetchone()[0])

    def close(self) -> None:
        self.connection.close()


class PostgreSQLAdapter:
    """Short-lived PostgreSQL test adapter; never used by the production Worker."""

    placeholder = "%s"

    def __init__(self, connection: Any, integrity_error: type[BaseException]) -> None:
        self.connection = connection
        self.integrity_error = integrity_error

    @classmethod
    def from_environment(cls) -> PostgreSQLAdapter:
        dsn = os.environ.get("OPOINT_POSTGRES_TEST_DSN", "").strip()
        if not dsn:
            raise RuntimeError("OPOINT_POSTGRES_TEST_DSN is required for PostgreSQL tests")

        try:
            import psycopg
        except ImportError:
            raise RuntimeError("Install the pinned relational-spike requirements first") from None

        try:
            connection = psycopg.connect(dsn, connect_timeout=5, autocommit=True)
        except Exception:
            # Do not include the driver exception: it may contain connection details.
            raise RuntimeError("PostgreSQL test connection failed; connection details were suppressed") from None

        return cls(connection, psycopg.IntegrityError)

    def execute(self, statement: str, parameters: tuple[Any, ...] = ()) -> Any:
        return self.connection.execute(statement, parameters)

    @contextmanager
    def transaction(self) -> Iterator[PostgreSQLAdapter]:
        with self.connection.transaction():
            yield self

    def server_version(self) -> str:
        return str(self.execute("SHOW server_version").fetchone()[0])

    def close(self) -> None:
        self.connection.close()
