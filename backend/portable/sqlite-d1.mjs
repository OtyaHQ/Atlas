// Experimental, isolated Node/SQLite compatibility adapter for Atlas.
// This is NOT a general D1 replacement and is not wired into production.
// Only repository-owned static SQL may be passed here; no user-supplied SQL.
import { DatabaseSync } from "node:sqlite";

export function openRehearsalDatabase(filename = ":memory:", { readOnly = false } = {}) {
  const sqlite = new DatabaseSync(filename, { enableForeignKeyConstraints: true, readOnly });
  sqlite.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000");
  if (readOnly) sqlite.exec("PRAGMA query_only = ON");
  const owned = new WeakMap();

  function args(sql, values) {
    // Node 22 treats SQLite ?NNN as named bindings. Existing Atlas SQL uses
    // contiguous numeric placeholders. Reject mixed styles; no SQL parser or
    // arbitrary query API is supported by this rehearsal adapter.
    const numbered = [...sql.matchAll(/\?(\d+)/g)].map(match => Number(match[1]));
    if (!numbered.length) return values;
    if (/\?(?!\d)/.test(sql) || Math.max(...numbered) !== values.length
      || new Set(numbered).size !== values.length || numbered.some(n => n < 1)) {
      throw new Error("Unsupported or incomplete numeric placeholder binding");
    }
    return [Object.fromEntries(values.map((value, i) => ["?" + (i + 1), value]))];
  }

  function prepare(sql, values = []) {
    const statement = {
      bind(...bound) { return prepare(sql, bound); },
      async first(column) {
        const row = sqlite.prepare(sql).get(...args(sql, values));
        if (!row) return null;
        if (column !== undefined) {
          if (!Object.hasOwn(row, column)) throw new Error("Unknown result column");
          return row[column];
        }
        return { ...row };
      },
      async all() {
        const prepared = sqlite.prepare(sql);
        return { success: true, results: prepared.all(...args(sql, values)).map(row => ({ ...row })), meta: { changes: 0 } };
      },
      async run() { return execute(sql, values); },
    };
    owned.set(statement, { sql, values });
    return Object.freeze(statement);
  }

  function execute(sql, values) {
    const prepared = sqlite.prepare(sql);
    if (prepared.columns().length) {
      return { success: true, results: prepared.all(...args(sql, values)).map(row => ({ ...row })), meta: { changes: 0 } };
    }
    const result = prepared.run(...args(sql, values));
    return { success: true, results: [], meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }

  const DB = Object.freeze({
    prepare(sql) { return prepare(sql); },
    async batch(statements) {
      // Validate statement ownership before starting the transaction. No await
      // inside the transaction: one connection, one synchronous execution unit.
      const plans = statements.map(statement => {
        const plan = owned.get(statement);
        if (!plan) throw new TypeError("Statement belongs to a different database");
        return plan;
      });
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = plans.map(({ sql, values }) => execute(sql, values));
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        try { sqlite.exec("ROLLBACK"); } catch { /* SQLite may already have rolled back. */ }
        throw error;
      }
    },
  });
  return { DB, sqlite, close: () => sqlite.close() };
}
