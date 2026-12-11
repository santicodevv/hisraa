import "server-only";

type Environment = Record<string, string | undefined>;

export function validateDeploymentConfiguration(env: Environment = process.env): void {
  if (env.NODE_ENV !== "production") {
    if (env.DEPLOYMENT_ENVIRONMENT)
      throw new Error("Un entorno desplegado debe ejecutar NODE_ENV=production.");
    return;
  }
  const errors: string[] = [];
  const deployment = env.DEPLOYMENT_ENVIRONMENT;
  if (deployment !== "staging" && deployment !== "production") {
    throw new Error(
      "DEPLOYMENT_ENVIRONMENT debe ser staging o production al iniciar la web desplegada.",
    );
  }
  const prefix = `hisraa-${deployment}`;
  if (env.DEPLOYMENT_RESOURCE_PREFIX !== prefix)
    errors.push("DEPLOYMENT_RESOURCE_PREFIX no coincide con el entorno.");
  const domain = env.APP_BASE_DOMAIN ?? "";
  if (
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain) ||
    domain.toLowerCase().includes("localhost") ||
    (deployment === "staging"
      ? !domain.startsWith("staging.")
      : domain.split(".").includes("staging"))
  )
    errors.push("APP_BASE_DOMAIN debe identificar el dominio público del entorno.");

  if (!isValidApiBaseUrl(env, deployment, prefix))
    errors.push(
      "API_BASE_URL debe ser https://<DEPLOYMENT_API_HOST> sin ruta (o el servicio privado interno del mismo entorno); en staging el host requiere la etiqueta staging y en producción no.",
    );
  const internalKey = env.INTERNAL_API_KEY ?? "";
  if (internalKey.length < 32 || /change_me|replace_with|placeholder/i.test(internalKey))
    errors.push("INTERNAL_API_KEY debe tener al menos 32 caracteres y no ser un marcador.");

  const redis = parseUrl(env.REDIS_URL);
  if (
    !redis ||
    !isAllowedRedisProtocol(redis, prefix) ||
    !isRedisService(redis.hostname, prefix, env.DEPLOYMENT_REDIS_HOST) ||
    !redis.password ||
    /change_me|placeholder/i.test(redis.password) ||
    !["", "/", "/0"].includes(redis.pathname) ||
    redis.search ||
    redis.hash
  )
    errors.push("REDIS_URL requiere TLS, contraseña y Redis privado del mismo entorno (base 0).");
  if (env.SESSION_COOKIE_SECURE !== "true") errors.push("SESSION_COOKIE_SECURE debe ser true.");
  const key = env.SESSION_ENCRYPTION_KEY ?? "";
  if (
    !/^[A-Za-z0-9+/]{43}=$/.test(key) ||
    Buffer.from(key, "base64").length !== 32 ||
    new Set(Buffer.from(key, "base64")).size < 8
  )
    errors.push("SESSION_ENCRYPTION_KEY debe ser una clave aleatoria de 32 bytes en Base64.");
  if (errors.length)
    throw new Error(`Configuración de despliegue web inválida:\n- ${errors.join("\n- ")}`);
}

function parseUrl(raw: string | undefined): URL | null {
  try {
    return raw ? new URL(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Reglas de API_BASE_URL:
 * - Forma privada (compose): `http(s)://hisraa-<env>-api[.*.internal]` sin DEPLOYMENT_API_HOST.
 * - Cualquier otro host (API pública, p. ej. Railway): https obligatorio y host == DEPLOYMENT_API_HOST,
 *   con etiqueta `staging` en staging y sin ella en producción.
 */
function isValidApiBaseUrl(env: Environment, deployment: string, prefix: string): boolean {
  const api = parseUrl(env.API_BASE_URL);
  if (!api || api.username || api.password || api.pathname !== "/" || api.search || api.hash)
    return false;
  if (!["http:", "https:"].includes(api.protocol)) return false;
  if (isPrivateService(api.hostname, `${prefix}-api`)) return true;
  const expected = (env.DEPLOYMENT_API_HOST ?? "").toLowerCase();
  if (
    api.protocol !== "https:" ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(expected) ||
    api.hostname !== expected ||
    api.hostname.includes("localhost")
  )
    return false;
  const hasStagingLabel = api.hostname.split(".").includes("staging");
  return deployment === "staging" ? hasStagingLabel : !hasStagingLabel;
}

/**
 * TLS obligatorio, salvo el Redis privado del mismo entorno en la red interna de Railway
 * (`<prefix>-redis.railway.internal`), que ya va cifrada entre servicios y no ofrece TLS.
 */
function isAllowedRedisProtocol(redis: URL, prefix: string): boolean {
  if (redis.protocol === "rediss:") return true;
  return redis.protocol === "redis:" && redis.hostname === `${prefix}-redis.railway.internal`;
}

function isRedisService(host: string, prefix: string, expectedHost: string | undefined): boolean {
  if (expectedHost)
    return /^[a-z0-9.-]+$/i.test(expectedHost) && host === expectedHost.toLowerCase();
  return isPrivateService(host, `${prefix}-redis`);
}

function isPrivateService(host: string, name: string): boolean {
  return host === name || (host.startsWith(`${name}.`) && host.endsWith(".internal"));
}

export function deploymentRedisKey(key: string, env: Environment = process.env): string {
  const deployment = env.DEPLOYMENT_ENVIRONMENT;
  if (deployment === "staging" || deployment === "production") return `hisraa-${deployment}:${key}`;
  return key;
}
