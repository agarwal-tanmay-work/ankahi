import type { NextFunction, Request, Response } from "express";

// Protection for the routes that spend the Sarvam / Claude keys.
//  1. Same origin: browsers send Origin (and Sec-Fetch-Site) on every POST/DELETE, so only this
//     app's own pages may call them. A request without those headers is accepted only from this
//     machine (local development, the Docker server).
//  2. Rate limits: per client, and an overall ceiling per server instance.

const LOCAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const allowed = () => (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

function isLoopback(req: Request): boolean {
  if (req.get("x-forwarded-for") || req.get("x-real-ip")) return false;
  const a = req.socket.remoteAddress ?? "";
  return a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
}

export function sameOrigin(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const origin = req.get("origin");
  if (origin) {
    try {
      const o = new URL(origin);
      const host = req.get("x-forwarded-host") ?? req.get("host");
      if (o.host === host || LOCAL.has(o.hostname) || o.hostname.endsWith(".localhost") || allowed().includes(o.origin)) return next();
    } catch {
      /* malformed Origin: refuse */
    }
    return res.status(403).json({ error: "forbidden_origin" });
  }
  if (req.get("sec-fetch-site") === "same-origin" || isLoopback(req)) return next();
  return res.status(403).json({ error: "forbidden_origin" });
}

const buckets = new Map<string, { n: number; reset: number }>();
const clientId = (req: Request) =>
  req.get("x-real-ip") ?? req.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.socket.remoteAddress ?? "unknown";

function take(key: string, max: number, windowMs: number): number {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) {
    b = { n: 0, reset: now + windowMs };
    buckets.set(key, b);
  }
  b.n++;
  if (buckets.size > 10000) for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
  return b.n > max ? Math.ceil((b.reset - now) / 1000) : 0;
}

/** At most `max` calls per client per window, and at most 2,000 paid calls per hour per instance. */
export function limit(name: string, max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const wait = take(`${name}:${clientId(req)}`, max, windowMs) || take("all-paid-calls", 2000, 3600_000);
    if (wait) {
      res.set("Retry-After", String(wait));
      return res.status(429).json({ error: "rate_limited" });
    }
    next();
  };
}

/** Normalises a phrase for the "own voice says only the phrase bank" check. */
export const normPhrase = (s: string) => s.trim().replace(/[\s।.!?,"']+$/u, "").replace(/\s+/g, " ");
