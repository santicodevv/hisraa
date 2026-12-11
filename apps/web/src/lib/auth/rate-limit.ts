import "server-only";
import { deploymentRedisKey } from "@/lib/config/deployment";
import { NextResponse } from "next/server";
import { getRedisClient } from "@/lib/auth/redis";

export interface RateLimitOptions {
  bucket: string;
  clientIp: string;
  host: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

interface MemoryBucket {
  count: number;
  resetAtMs: number;
}

const MAX_MEMORY_BUCKETS = 5000;
const memoryFallback = new Map<string, MemoryBucket>();

/**
 * Extrae la IP real del cliente.
 * En Vercel solo se confía en `x-vercel-forwarded-for` / `x-real-ip`, que el edge sobrescribe;
 * cualquier otra cabecera (`cf-connecting-ip`, el primer salto de `x-forwarded-for`) la puede
 * enviar el propio cliente y permitiría esquivar o abusar de los límites por IP.
 * Fuera de Vercel (Compose detrás de un proxy propio) se usa `x-real-ip` y, como último
 * recurso, el primer salto de `x-forwarded-for` fijado por ese proxy.
 */
export function extractClientIp(headers: Headers): string {
  const candidates =
    process.env.VERCEL === "1"
      ? [headers.get("x-vercel-forwarded-for")?.split(",")[0], headers.get("x-real-ip")]
      : [headers.get("x-real-ip"), headers.get("x-forwarded-for")?.split(",")[0]];

  for (const raw of candidates) {
    const cleaned = sanitizeIp(raw);
    if (cleaned) {
      return cleaned;
    }
  }

  return "unknown";
}

function sanitizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  // Solo caracteres válidos de IPv4 / IPv6 (incluyendo puerto o prefijo ::ffff:)
  if (!/^[0-9a-fA-F:.]+$/.test(trimmed)) return null;
  return trimmed;
}

function checkMemoryRateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  if (memoryFallback.size >= MAX_MEMORY_BUCKETS) {
    for (const [k, v] of memoryFallback) {
      if (v.resetAtMs <= now) {
        memoryFallback.delete(k);
      }
    }
    if (memoryFallback.size >= MAX_MEMORY_BUCKETS) {
      memoryFallback.clear();
    }
  }

  const existing = memoryFallback.get(key);
  if (!existing || existing.resetAtMs <= now) {
    memoryFallback.set(key, { count: 1, resetAtMs: now + windowMs });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
  return {
    allowed: existing.count <= limit,
    limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds,
  };
}

/**
 * Aplica rate limiting de ventana fija por IP real y host usando Redis compartido,
 * con degradación segura a memoria local si Redis no responde.
 */
export async function checkIpRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const normalizedHost =
    options.host
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9.:-]/g, "") || "default";
  const key = deploymentRedisKey(
    `knorooms:rl:${options.bucket}:${normalizedHost}:${options.clientIp}`,
  );

  try {
    const redis = getRedisClient();
    const count = await redis.incr(key);
    let ttlMs: number;
    if (count === 1) {
      await redis.pexpire(key, options.windowSeconds * 1000);
      ttlMs = options.windowSeconds * 1000;
    } else {
      ttlMs = await redis.pttl(key);
      if (ttlMs < 0) {
        await redis.pexpire(key, options.windowSeconds * 1000);
        ttlMs = options.windowSeconds * 1000;
      }
    }

    const retryAfterSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
    return {
      allowed: count <= options.limit,
      limit: options.limit,
      remaining: Math.max(0, options.limit - count),
      retryAfterSeconds,
    };
  } catch {
    return checkMemoryRateLimit(key, options.limit, options.windowSeconds);
  }
}

export function buildRateLimitProblemResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      title: "Demasiados intentos",
      status: 429,
      detail: `Has superado el límite de solicitudes desde esta dirección IP. Espera ${result.retryAfterSeconds} segundos e inténtalo nuevamente.`,
      type: "https://knorooms.com/problems/rate-limit",
    },
    {
      status: 429,
      headers: {
        "Content-Type": "application/problem+json",
        "Cache-Control": "no-store",
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
      },
    },
  );
}

/**
 * Solo para pruebas unitarias.
 */
export function resetMemoryRateLimiterForTests(): void {
  memoryFallback.clear();
}
