import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { FeasibilityResult } from "../types.js";
import { config } from "../config.js";

// Plain-JSON file cache — no native module, no compilation. Works everywhere
// Node runs. Fine for the few-hundred-entry scale of a feasibility cache.

interface Entry {
  result: FeasibilityResult;
  updated_at: string;
  seeded: boolean;
}

const TTL_DAYS = 30;
const path = config.dbPath;

let store: Record<string, Entry> = load();

function load(): Record<string, Entry> {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}

function persist(): void {
  // Atomic write: temp file + rename, so a crash never corrupts the cache.
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(store), "utf8");
  renameSync(tmp, path);
}

export function cacheKey(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, " ").trim();
}

export function getCache(key: string): FeasibilityResult | null {
  const e = store[key];
  if (!e) return null;
  if (!e.seeded) {
    const age = Date.now() - Date.parse(e.updated_at);
    if (age > TTL_DAYS * 86_400_000) return null;
  }
  return { ...e.result, cachedAt: e.updated_at };
}

export function setCache(key: string, result: FeasibilityResult, seeded = false): void {
  store[key] = { result, updated_at: new Date().toISOString(), seeded };
  persist();
}

export function countCache(): { total: number; seeded: number } {
  const entries = Object.values(store);
  return { total: entries.length, seeded: entries.filter((e) => e.seeded).length };
}
