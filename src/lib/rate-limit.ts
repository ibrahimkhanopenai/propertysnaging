/**
 * Sliding-window rate limiter kept in process memory.
 * Fine for the single self-hosted Node server (docs/deployment-local.md). If the site ever
 * runs on several instances, move the store to MySQL/Redis — each instance would count separately.
 */
export type RateLimiter = {
  /** Records a hit for `key` and returns true when the key is over the limit. */
  hit(key: string, now?: number): boolean;
  /** Clears a key (e.g. after a successful login). */
  reset(key: string): void;
};

export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: { limit: number; windowMs: number; maxKeys?: number }): RateLimiter {
  const hits = new Map<string, number[]>();

  function prune(now: number) {
    for (const [k, ts] of hits) if (!ts.length || now - ts[ts.length - 1] >= windowMs) hits.delete(k);
  }

  return {
    hit(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      recent.push(now);
      hits.set(key, recent);
      // Bound memory: drop expired keys, then the oldest ones if a flood of IPs keeps it full
      if (hits.size > maxKeys) {
        prune(now);
        for (const k of hits.keys()) {
          if (hits.size <= maxKeys) break;
          hits.delete(k);
        }
      }
      return recent.length > limit;
    },
    reset(key) {
      hits.delete(key);
    },
  };
}

/**
 * Uses per key over the last 24 hours. Unlike the limiter above, a refused try is not counted (so trying
 * again does not make the wait longer) and a use can be given back when our side failed.
 */
export function createDailyQuota(limit: number, maxKeys = 10_000) {
  const uses = new Map<string, number[]>();
  const recent = (key: string, now: number) => (uses.get(key) ?? []).filter((t) => now - t < 24 * 60 * 60_000);
  return {
    /** Counts one use and returns true, or returns false when the limit is reached. */
    take(key: string, now = Date.now()): boolean {
      const times = recent(key, now);
      if (times.length >= limit) return false;
      uses.delete(key); // re-added last, so the longest unused key is dropped first
      uses.set(key, [...times, now]);
      if (uses.size > maxKeys) uses.delete(uses.keys().next().value!);
      return true;
    },
    giveBack(key: string) {
      uses.get(key)?.pop();
    },
  };
}

/** Client IP from the reverse proxy header (first hop), or "local" in dev. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || "local";
}
