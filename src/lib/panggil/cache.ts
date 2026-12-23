import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

interface CacheEnvelope<T> {
  value: T;
  fetchedAt: number;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

let resolvedCacheDir: string | null = null;
let diskDisabled = false;

async function getCacheDir(): Promise<string | null> {
  if (diskDisabled) return null;
  if (resolvedCacheDir) return resolvedCacheDir;

  const candidates = [
    process.env.PANGGIL_CACHE_DIR,
    path.join(process.cwd(), ".cache", "panggil-idx"),
    path.join(os.tmpdir(), "ihsg-scanner-panggil-idx"),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    try {
      await fs.mkdir(dir, { recursive: true });
      resolvedCacheDir = dir;
      return dir;
    } catch {
      // Try next candidate
    }
  }

  diskDisabled = true;
  return null;
}

function safeFileKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, "_") + ".json";
}

export async function getCachedEntry<T>(
  key: string
): Promise<CacheEnvelope<T> | null> {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  if (mem) {
    if (mem.expiresAt > now) {
      return mem;
    }
    memoryCache.delete(key);
  }

  const dir = await getCacheDir();
  if (!dir) return null;

  try {
    const filePath = path.join(dir, safeFileKey(key));
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (parsed && typeof parsed.expiresAt === "number" && parsed.expiresAt > now) {
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Cache miss or corrupted file
  }

  return null;
}

export async function setCachedEntry<T>(
  key: string,
  value: T,
  ttlMs: number
): Promise<CacheEnvelope<T>> {
  const now = Date.now();
  const envelope: CacheEnvelope<T> = {
    value,
    fetchedAt: now,
    expiresAt: now + ttlMs,
  };
  memoryCache.set(key, envelope);

  const dir = await getCacheDir();
  if (dir) {
    try {
      const filePath = path.join(dir, safeFileKey(key));
      await fs.writeFile(filePath, JSON.stringify(envelope), "utf8");
    } catch {
      // Ignore disk write failure; memory cache still works
    }
  }

  return envelope;
}

export async function getOrLoadCached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  forceRefresh = false
): Promise<{
  value: T;
  fromCache: boolean;
  fetchedAt: number;
  expiresAt: number;
}> {
  if (!forceRefresh) {
    const existing = await getCachedEntry<T>(key);
    if (existing) {
      return {
        value: existing.value,
        fromCache: true,
        fetchedAt: existing.fetchedAt,
        expiresAt: existing.expiresAt,
      };
    }
  }

  const pending = inFlight.get(key) as Promise<CacheEnvelope<T>> | undefined;
  if (pending) {
    const env = await pending;
    return {
      value: env.value,
      fromCache: false,
      fetchedAt: env.fetchedAt,
      expiresAt: env.expiresAt,
    };
  }

  const task = (async () => {
    const value = await loader();
    return setCachedEntry(key, value, ttlMs);
  })();

  inFlight.set(key, task);
  try {
    const env = await task;
    return {
      value: env.value,
      fromCache: false,
      fetchedAt: env.fetchedAt,
      expiresAt: env.expiresAt,
    };
  } finally {
    inFlight.delete(key);
  }
}

export function getMemoryCacheSize(): number {
  return memoryCache.size;
}

export function clearMemoryCache(): void {
  memoryCache.clear();
}
