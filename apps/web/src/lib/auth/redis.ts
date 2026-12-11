import "server-only";
import Redis from "ioredis";
import { SESSION_COMMAND_TIMEOUT_MS } from "@/lib/auth/auth-timeouts";

const globalForRedis = globalThis as unknown as {
  hisraaRedis?: Redis;
};

export function getRedisClient(): Redis {
  if (globalForRedis.hisraaRedis) {
    return globalForRedis.hisraaRedis;
  }

  const redisUrl = (process.env.REDIS_URL ?? "redis://localhost:6379").trim();
  // rediss:// habilita TLS (Upstash incluido) sin opciones adicionales. El cliente se crea una sola vez
  // por instancia (globalThis) para reutilizar la conexión entre invocaciones serverless.
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableReadyCheck: false,
    connectTimeout: 4000,
    commandTimeout: SESSION_COMMAND_TIMEOUT_MS,
    retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
  });

  // Prevent unhandled error events from crashing the Node.js process when Redis is unreachable
  client.on("error", () => {
    // Errors are handled at call sites
  });

  // Cachear siempre el singleton (también en producción) para evitar fugas de conexiones TCP a Redis.
  globalForRedis.hisraaRedis = client;

  return client;
}
