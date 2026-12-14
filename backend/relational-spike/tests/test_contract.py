from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from adapter import PostgreSQLAdapter, SQLiteAdapter


POSTGRES_DSN = os.environ.get("OPOINT_POSTGRES_TEST_DSN", "").strip()
if os.environ.get("OPOINT_REQUIRE_POSTGRES") == "1" and not POSTGRES_DSN:
    raise RuntimeError("CI requires OPOINT_POSTGRES_TEST_DSN for the PostgreSQL contract suite")


class RelationalAdapterContract:
    adapter_factory: Any
    placeholder: str

    def setUp(self) -> None:
        self.db = self.adapter_factory()
        self.placeholder = self.db.placeholder
        self.db.execute(
            """
            CREATE TEMP TABLE opoint_spike_sales (
                id TEXT PRIMARY KEY,
                company_id TEXT NOT NULL,
                idempotency_key TEXT NOT NULL,
                amount_units BIGINT NOT NULL CHECK (amount_units > 0),
                UNIQUE (company_id, idempotency_key),
                UNIQUE (company_id, id)
            )
            """
        )
        self.db.execute(
            """
            CREATE TEMP TABLE opoint_spike_journal_lines (
                id TEXT PRIMARY KEY,
                company_id TEXT NOT NULL,
                sale_id TEXT NOT NULL,
                account_code TEXT NOT NULL,
                debit_units BIGINT NOT NULL DEFAULT 0 CHECK (debit_units >= 0),
                credit_units BIGINT NOT NULL DEFAULT 0 CHECK (credit_units >= 0),
                CHECK (
                    (debit_units > 0 AND credit_units = 0)
                    OR (credit_units > 0 AND debit_units = 0)
                ),
                FOREIGN KEY (company_id, sale_id)
                    REFERENCES opoint_spike_sales(company_id, id)
            )
            """
        )

    def tearDown(self) -> None:
        self.db.close()

    def _insert_sale(
        self,
        sale_id: str,
        company_id: str,
        idempotency_key: str,
        amount_units: int,
    ) -> None:
        p = self.placeholder
        self.db.execute(
            f"INSERT INTO opoint_spike_sales "
            f"(id, company_id, idempotency_key, amount_units) "
            f"VALUES ({p}, {p}, {p}, {p})",
            (sale_id, company_id, idempotency_key, amount_units),
        )

    def _count(self, table: str) -> int:
        return int(self.db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])

    def test_database_is_reachable_and_reports_a_version(self) -> None:
        self.assertTrue(self.db.server_version())
        self.assertEqual(int(self.db.execute("SELECT 1").fetchone()[0]), 1)

    def test_company_scoped_query_returns_only_the_requested_company(self) -> None:
        with self.db.transaction():
            self._insert_sale("sale-a", "company-a", "key-a", 1200)
            self._insert_sale("sale-b", "company-b", "key-b", 2400)

        p = self.placeholder
        rows = self.db.execute(
            f"SELECT id FROM opoint_spike_sales WHERE company_id = {p} ORDER BY id",
            ("company-a",),
        ).fetchall()
        self.assertEqual([row[0] for row in rows], ["sale-a"])

    def test_idempotency_key_is_unique_within_a_company_not_globally(self) -> None:
        self._insert_sale("sale-a", "company-a", "same-key", 1200)

        with self.assertRaises(self.db.integrity_error):
            with self.db.transaction():
                self._insert_sale("sale-a-duplicate", "company-a", "same-key", 1200)

        # A distinct customer installation can use the same opaque request key.
        self._insert_sale("sale-b", "company-b", "same-key", 1200)
        self.assertEqual(self._count("opoint_spike_sales"), 2)

    def test_sale_and_journal_changes_roll_back_as_one_transaction(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "synthetic failure"):
            with self.db.transaction():
                self._insert_sale("sale-rollback", "company-a", "rollback-key", 5000)
                p = self.placeholder
                self.db.execute(
                    f"INSERT INTO opoint_spike_journal_lines "
                    f"(id, company_id, sale_id, account_code, debit_units) "
                    f"VALUES ({p}, {p}, {p}, {p}, {p})",
                    ("journal-rollback", "company-a", "sale-rollback", "CASH", 5000),
                )
                raise RuntimeError("synthetic failure after first journal write")

        self.assertEqual(self._count("opoint_spike_sales"), 0)
        self.assertEqual(self._count("opoint_spike_journal_lines"), 0)

    def test_balanced_journal_uses_integer_amounts_and_commits_together(self) -> None:
        with self.db.transaction():
            self._insert_sale("sale-posted", "company-a", "posted-key", 7250)
            p = self.placeholder
            self.db.execute(
                f"INSERT INTO opoint_spike_journal_lines "
                f"(id, company_id, sale_id, account_code, debit_units) "
                f"VALUES ({p}, {p}, {p}, {p}, {p})",
                ("journal-debit", "company-a", "sale-posted", "CASH", 7250),
            )
            self.db.execute(
                f"INSERT INTO opoint_spike_journal_lines "
                f"(id, company_id, sale_id, account_code, credit_units) "
                f"VALUES ({p}, {p}, {p}, {p}, {p})",
                ("journal-credit", "company-a", "sale-posted", "SALES", 7250),
            )

        totals = self.db.execute(
            "SELECT SUM(debit_units), SUM(credit_units) "
            "FROM opoint_spike_journal_lines WHERE sale_id = "
            + self.placeholder,
            ("sale-posted",),
        ).fetchone()
        self.assertEqual(int(totals[0]), 7250)
        self.assertEqual(int(totals[1]), 7250)
        stored_lines = self.db.execute(
            "SELECT debit_units, credit_units FROM opoint_spike_journal_lines "
            "WHERE sale_id = " + self.placeholder + " ORDER BY id",
            ("sale-posted",),
        ).fetchall()
        self.assertEqual(len(stored_lines), 2)
        self.assertIsInstance(stored_lines[0][0], int)
        self.assertIsInstance(stored_lines[0][1], int)
        self.assertIsInstance(stored_lines[1][0], int)
        self.assertIsInstance(stored_lines[1][1], int)

    def test_foreign_key_rejects_journal_line_without_a_sale(self) -> None:
        p = self.placeholder
        with self.assertRaises(self.db.integrity_error):
            with self.db.transaction():
                self.db.execute(
                    f"INSERT INTO opoint_spike_journal_lines "
                    f"(id, company_id, sale_id, account_code, debit_units) "
                    f"VALUES ({p}, {p}, {p}, {p}, {p})",
                    ("orphan-journal", "company-a", "missing-sale", "CASH", 100),
                )

    def test_journal_line_cannot_reference_another_company_sale(self) -> None:
        self._insert_sale("sale-a", "company-a", "key-a", 1200)
        p = self.placeholder

        with self.assertRaises(self.db.integrity_error):
            with self.db.transaction():
                self.db.execute(
                    f"INSERT INTO opoint_spike_journal_lines "
                    f"(id, company_id, sale_id, account_code, debit_units) "
                    f"VALUES ({p}, {p}, {p}, {p}, {p})",
                    ("cross-company-journal", "company-b", "sale-a", "CASH", 100),
                )

        self.assertEqual(self._count("opoint_spike_journal_lines"), 0)

    def test_database_rejects_non_positive_amounts(self) -> None:
        with self.assertRaises(self.db.integrity_error):
            with self.db.transaction():
                self._insert_sale("sale-invalid", "company-a", "invalid-key", 0)


class SQLiteRelationalAdapterContract(RelationalAdapterContract, unittest.TestCase):
    adapter_factory = SQLiteAdapter


@unittest.skipUnless(POSTGRES_DSN, "PostgreSQL service is not configured outside CI")
class PostgreSQLRelationalAdapterContract(RelationalAdapterContract, unittest.TestCase):
    adapter_factory = staticmethod(PostgreSQLAdapter.from_environment)


if __name__ == "__main__":
    unittest.main()
