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
  const prefix = `knorooms-${deployment}`;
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

  const api = parseUrl(env.API_BASE_URL);
  if (
    !api ||
    !["http:", "https:"].includes(api.protocol) ||
    !isPrivateService(api.hostname, `${prefix}-api`) ||
    api.username ||
    api.password ||
    api.pathname !== "/" ||
    api.search ||
    api.hash
  )
    errors.push("API_BASE_URL debe apuntar a la API privada del mismo entorno.");

  const redis = parseUrl(env.REDIS_URL);
  if (
    !redis ||
    redis.protocol !== "rediss:" ||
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
  if (deployment === "staging" || deployment === "production")
    return `knorooms-${deployment}:${key}`;
  return key;
}
