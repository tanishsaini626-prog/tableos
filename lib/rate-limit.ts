import { NextResponse } from "next/server";

/**
 * Lightweight, zero-dependency sliding-window rate limiter keyed by IP + route.
 * Automatically prunes expired buckets to avoid unbounded memory growth.
 */

const buckets = new Map<string, number[]>();
let lastPruneMs = Date.now();

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

function pruneOldBuckets(nowMs: number, maxWindowMs: number): void {
  if (nowMs - lastPruneMs < 60_000) return;
  lastPruneMs = nowMs;
  for (const [key, timestamps] of buckets.entries()) {
    const active = timestamps.filter((t) => nowMs - t < maxWindowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      buckets.set(key, active);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  request: Request,
  routeKey: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const nowMs = Date.now();
  pruneOldBuckets(nowMs, Math.max(windowMs, 5 * 60_000));

  const ip = getClientIp(request);
  const key = `${routeKey}:${ip}`;
  const existing = (buckets.get(key) ?? []).filter((t) => nowMs - t < windowMs);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    buckets.set(key, existing);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  existing.push(nowMs);
  buckets.set(key, existing);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitExceededResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      error: `Too many requests. Please retry in ${retryAfterSeconds}s.`,
      code: "RATE_LIMITED",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}
