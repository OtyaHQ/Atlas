// Apply only the repository's canonical bootstrap and forward migrations to
// a brand-new isolated rehearsal database. Never accepts a remote endpoint.
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { EXPECTED_MIGRATIONS } from "../schema/migration-catalog.mjs";
export function bootstrapRehearsal(sqlite) {
  const existing = sqlite.prepare("SELECT count(*) AS total FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").get();
  if (existing.total !== 0) throw new Error("Rehearsal bootstrap requires an empty database");
  const base = new URL("../schema/", import.meta.url);
  const names = readdirSync(new URL("migrations/", base)).sort();
  const expectedNames = EXPECTED_MIGRATIONS.slice(3).map(([version]) => version + ".sql");
  if (JSON.stringify(names) !== JSON.stringify(expectedNames)) throw new Error("Unexpected migration inventory");
  const sources = names.map((name, index) => {
    const [version, hash] = EXPECTED_MIGRATIONS[index + 3];
    const sql = readFileSync(new URL("migrations/" + name, base), "utf8");
    // 0011 was historically applied and recorded separately. Preserve its
    // immutable SQL and explicitly record its reviewed checksum locally.
    if (version === "0011_single_company_guard") {
      if (createHash("sha256").update(sql).digest("hex") !== hash) throw new Error("Migration 0011 checksum mismatch");
    } else if (index + 4 >= 12) {
      const marker = /^-- Checksum covers the DDL.*$/m.exec(sql);
      if (!marker || createHash("sha256").update(sql.slice(0, marker.index)).digest("hex") !== hash) {
        throw new Error("Forward migration checksum mismatch: " + version);
      }
    }
    return { version, hash, sql };
  });
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    sqlite.exec(readFileSync(new URL("bootstrap.sql", base), "utf8"));
    for (const { version, hash, sql } of sources) {
      sqlite.exec(sql);
      if (version === "0011_single_company_guard") {
        sqlite.prepare("INSERT INTO opoint_schema_migrations (version, checksum_sha256, applied_at) VALUES (?, ?, CURRENT_TIMESTAMP)").run(version, hash);
      }
    }
    const ledger = sqlite.prepare("SELECT version,checksum_sha256 FROM opoint_schema_migrations ORDER BY version").all()
      .map(row => [row.version, row.checksum_sha256]);
    if (JSON.stringify(ledger) !== JSON.stringify(EXPECTED_MIGRATIONS)) throw new Error("Rehearsal migration ledger mismatch");
    const integrity = sqlite.prepare("PRAGMA integrity_check").all();
    if (integrity.length !== 1 || integrity[0].integrity_check !== "ok" || sqlite.prepare("PRAGMA foreign_key_check").all().length) {
      throw new Error("Rehearsal schema integrity check failed");
    }
    // Rehearsal-only marker, never added to the production migration catalog.
    sqlite.exec("CREATE TABLE _atlas_rehearsal_marker(version INTEGER PRIMARY KEY CHECK(version=1)); INSERT INTO _atlas_rehearsal_marker VALUES(1);");
    sqlite.exec("COMMIT");
  } catch (error) {
    try { sqlite.exec("ROLLBACK"); } catch { /* already rolled back */ }
    throw error;
  }
}
