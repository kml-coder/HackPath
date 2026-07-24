import Database from "better-sqlite3";
import { FeasibilityResult } from "../types.js";
import { config } from "../config.js";

const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS cache (
    key        TEXT PRIMARY KEY,
    result     TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    seeded     INTEGER DEFAULT 0
  );
`);

const TTL_DAYS = 30;

export function cacheKey(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, " ").trim();
}

export function getCache(key: string): FeasibilityResult | null {
  const row = db
    .prepare("SELECT result, updated_at, seeded FROM cache WHERE key = ?")
    .get(key) as { result: string; updated_at: string; seeded: number } | undefined;
  if (!row) return null;

  // Seeded entries never expire; live entries expire after TTL.
  if (!row.seeded) {
    const age = Date.now() - Date.parse(row.updated_at);
    if (age > TTL_DAYS * 86_400_000) return null;
  }
  const r = JSON.parse(row.result) as FeasibilityResult;
  r.cachedAt = row.updated_at;
  return r;
}

export function setCache(key: string, result: FeasibilityResult, seeded = false): void {
  db.prepare(
    `INSERT OR REPLACE INTO cache (key, result, updated_at, seeded) VALUES (?, ?, ?, ?)`
  ).run(key, JSON.stringify(result), new Date().toISOString(), seeded ? 1 : 0);
}

export function countCache(): { total: number; seeded: number } {
  const total = (db.prepare("SELECT COUNT(*) c FROM cache").get() as any).c;
  const seeded = (db.prepare("SELECT COUNT(*) c FROM cache WHERE seeded = 1").get() as any).c;
  return { total, seeded };
}
