import hashlib
import sqlite3
import tempfile
import unittest
from pathlib import Path

from verify_backup_restore import RestoreError, verify_restore


class RestoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "snapshot.sql"

    def write(self, sql):
        data = sql.encode("utf-8")
        self.path.write_bytes(data)
        return hashlib.sha256(data).hexdigest()

    def test_portable_round_trip(self):
        db = sqlite3.connect(":memory:")
        try:
            db.executescript("""
                CREATE TABLE parent(id INTEGER PRIMARY KEY);
                CREATE TABLE child(id INTEGER PRIMARY KEY, parent_id REFERENCES parent(id));
                INSERT INTO parent VALUES(1);
                INSERT INTO child VALUES(2,1);
            """)
            digest = self.write("\n".join(db.iterdump()))
        finally:
            db.close()
        result = verify_restore(self.path, digest, ["parent", "child"])
        self.assertTrue(result["verified"])
        self.assertEqual(result["expected_tables"], 2)

    def test_changed_backup_rejected(self):
        digest = self.write("CREATE TABLE a(id INTEGER);")
        self.write("CREATE TABLE b(id INTEGER);")
        with self.assertRaisesRegex(RestoreError, "checksum"):
            verify_restore(self.path, digest, ["a"])

    def test_omitted_table_rejected(self):
        digest = self.write("CREATE TABLE a(id INTEGER);")
        with self.assertRaisesRegex(RestoreError, "missing expected"):
            verify_restore(self.path, digest, ["a", "b"])

    def test_broken_foreign_key_rejected(self):
        digest = self.write("""
            CREATE TABLE parent(id INTEGER PRIMARY KEY);
            CREATE TABLE child(parent_id REFERENCES parent(id));
            INSERT INTO child VALUES(999);
        """)
        with self.assertRaisesRegex(RestoreError, "foreign key"):
            verify_restore(self.path, digest, ["parent", "child"])

    def test_database_attachment_rejected_without_creating_file(self):
        external = Path(self.temp.name) / "external.sqlite"
        digest = self.write(f"ATTACH DATABASE '{external.as_posix()}' AS external;")
        with self.assertRaises(RestoreError):
            verify_restore(self.path, digest, ["a"])
        self.assertFalse(external.exists())

    def test_incomplete_transaction_rejected(self):
        digest = self.write("BEGIN; CREATE TABLE a(id INTEGER);")
        with self.assertRaisesRegex(RestoreError, "incomplete transaction"):
            verify_restore(self.path, digest, ["a"])

    def test_untrusted_schema_pragma_rejected(self):
        digest = self.write("PRAGMA writable_schema=ON; CREATE TABLE a(id INTEGER);")
        with self.assertRaises(RestoreError):
            verify_restore(self.path, digest, ["a"])


if __name__ == "__main__":
    unittest.main()
