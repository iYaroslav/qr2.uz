// Минимальная реализация интерфейса D1 поверх встроенного node:sqlite —
// тесты идут через тот же драйвер drizzle-orm/d1, что и прод.
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

type Val = null | number | bigint | string | Uint8Array;

class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private params: Val[] = []) {}
  bind(...params: unknown[]) {
    return new Stmt(this.db, this.sql, params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : (p as Val))));
  }
  private prep(): StatementSync {
    return this.db.prepare(this.sql);
  }
  async all() {
    return { results: this.prep().all(...this.params), success: true, meta: {} };
  }
  async first(col?: string) {
    const row = this.prep().get(...this.params) as Record<string, unknown> | undefined;
    return row ? (col ? row[col] : row) : null;
  }
  async run() {
    const r = this.prep().run(...this.params);
    return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async raw() {
    const s = this.prep();
    s.setReturnArrays(true);
    return s.all(...this.params) as unknown as unknown[][];
  }
}

export function createD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const dir = path.resolve(import.meta.dirname, '../migrations');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const d1 = {
    prepare: (sql: string) => new Stmt(db, sql),
    batch: async (stmts: Stmt[]) => Promise.all(stmts.map((s) => s.all())),
    exec: async (sql: string) => { db.exec(sql); return { count: 0, duration: 0 }; },
  };
  return d1 as unknown as D1Database;
}
