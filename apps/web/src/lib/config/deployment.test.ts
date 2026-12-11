import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { deploymentRedisKey, validateDeploymentConfiguration } from "./deployment";

function valid(deployment = "staging"): Record<string, string> {
  return {
    NODE_ENV: "production",
    DEPLOYMENT_ENVIRONMENT: deployment,
    DEPLOYMENT_RESOURCE_PREFIX: `hisraa-${deployment}`,
    APP_BASE_DOMAIN: deployment === "staging" ? "staging.example.com" : "example.com",
    API_BASE_URL: `http://hisraa-${deployment}-api:8080`,
    INTERNAL_API_KEY: "k".repeat(16) + "m".repeat(16),
    REDIS_URL: `rediss://:test-only-password@hisraa-${deployment}-redis.internal:6379/0`,
    SESSION_COOKIE_SECURE: "true",
    SESSION_ENCRYPTION_KEY: Buffer.from(Array.from({ length: 32 }, (_, i) => i + 1)).toString(
      "base64",
    ),
  };
}

describe("aislamiento de despliegues web", () => {
  it("permite host TLS de proveedor explícito sin renombrar su certificado", () => {
    const env = {
      ...valid(),
      DEPLOYMENT_REDIS_HOST: "cache.provider.example",
      REDIS_URL: "rediss://:test-only-password@cache.provider.example:6380/0",
    };
    expect(() => validateDeploymentConfiguration(env)).not.toThrow();
    expect(() =>
      validateDeploymentConfiguration({
        ...env,
        REDIS_URL: "rediss://:test-only-password@other.provider.example:6380/0",
      }),
    ).toThrow();
  });
  it.each(["staging", "production"])(
    "acepta Redis privado de Railway sin TLS solo en su propio entorno (%s)",
    (environment) => {
      const env = {
        ...valid(environment),
        API_BASE_URL: `http://hisraa-${environment}-api.railway.internal:8080`,
        REDIS_URL: `redis://default:test-only-password@hisraa-${environment}-redis.railway.internal:6379`,
      };
      expect(() => validateDeploymentConfiguration(env)).not.toThrow();
      const other = environment === "staging" ? "production" : "staging";
      expect(() =>
        validateDeploymentConfiguration({
          ...env,
          REDIS_URL: `redis://default:test-only-password@hisraa-${other}-redis.railway.internal:6379`,
        }),
      ).toThrow();
      expect(() =>
        validateDeploymentConfiguration({
          ...env,
          REDIS_URL: `redis://default:test-only-password@hisraa-${environment}-redis.evil.internal:6379`,
        }),
      ).toThrow();
    },
  );
  it.each(["staging", "production"])("acepta configuración coherente de %s", (environment) => {
    expect(() => validateDeploymentConfiguration(valid(environment))).not.toThrow();
  });
  it("rechaza un devserver etiquetado como despliegue", () => {
    expect(() =>
      validateDeploymentConfiguration({ ...valid(), NODE_ENV: "development" }),
    ).toThrow();
  });
  it("conserva desarrollo local", () => {
    expect(() => validateDeploymentConfiguration({ NODE_ENV: "development" })).not.toThrow();
    expect(deploymentRedisKey("session:123", {})).toBe("session:123");
  });
  it.each([
    ["DEPLOYMENT_ENVIRONMENT", ""],
    ["DEPLOYMENT_RESOURCE_PREFIX", "hisraa-production"],
    ["APP_BASE_DOMAIN", "example.com"],
    ["API_BASE_URL", "http://hisraa-production-api:8080"],
    ["API_BASE_URL", "https://hisraa-staging-api.evil.com"],
    ["REDIS_URL", "rediss://:secret@hisraa-production-redis.internal/0"],
    ["REDIS_URL", "redis://:secret@hisraa-staging-redis/0"],
    ["REDIS_URL", "rediss://hisraa-staging-redis/0"],
    ["REDIS_URL", "rediss://:secret@hisraa-staging-redis/1"],
    ["SESSION_COOKIE_SECURE", "false"],
    ["SESSION_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="],
  ])("rechaza %s cruzado/inseguro sin exponer valores", (key, value) => {
    const env = { ...valid(), [key]: value };
    expect(() => validateDeploymentConfiguration(env)).toThrow();
    try {
      validateDeploymentConfiguration(env);
    } catch (error) {
      if (value.includes("secret")) expect(String(error)).not.toContain(value);
    }
  });
  describe("API pública y clave interna", () => {
    const publicEnv = (deployment: string) => ({
      ...valid(deployment),
      API_BASE_URL:
        deployment === "staging" ? "https://api.staging.hisraa.com" : "https://api.hisraa.com",
      DEPLOYMENT_API_HOST: deployment === "staging" ? "api.staging.hisraa.com" : "api.hisraa.com",
    });
    it.each(["staging", "production"])("acepta API pública https en %s", (d) => {
      expect(() => validateDeploymentConfiguration(publicEnv(d))).not.toThrow();
    });
    it.each([
      ["API_BASE_URL", "http://api.hisraa.com"],
      ["API_BASE_URL", "https://api.hisraa.com/api"],
      ["API_BASE_URL", "https://user:pw@api.hisraa.com"],
      ["API_BASE_URL", "https://api.hisraa.com?x=1"],
      ["API_BASE_URL", "https://api.evil.com"],
      ["DEPLOYMENT_API_HOST", ""],
    ])("rechaza producción con %s=%s", (key, value) => {
      expect(() =>
        validateDeploymentConfiguration({ ...publicEnv("production"), [key]: value }),
      ).toThrow();
    });
    it("exige etiqueta staging en staging y la prohíbe en producción", () => {
      expect(() =>
        validateDeploymentConfiguration({
          ...publicEnv("staging"),
          API_BASE_URL: "https://api.hisraa.com",
          DEPLOYMENT_API_HOST: "api.hisraa.com",
        }),
      ).toThrow();
      expect(() =>
        validateDeploymentConfiguration({
          ...publicEnv("production"),
          API_BASE_URL: "https://api.staging.hisraa.com",
          DEPLOYMENT_API_HOST: "api.staging.hisraa.com",
        }),
      ).toThrow();
    });
    it.each([
      ["", "falta"],
      ["short-key", "corta"],
      ["CHANGE_ME" + "x".repeat(30), "marcador CHANGE_ME"],
      ["REPLACE_WITH_" + "x".repeat(30), "marcador REPLACE_WITH"],
    ])("rechaza INTERNAL_API_KEY inválida (%s)", (value) => {
      const env = { ...publicEnv("production"), INTERNAL_API_KEY: value };
      expect(() => validateDeploymentConfiguration(env)).toThrow(/INTERNAL_API_KEY/);
    });
    it("acepta Redis Upstash con DEPLOYMENT_REDIS_HOST", () => {
      expect(() =>
        validateDeploymentConfiguration({
          ...publicEnv("production"),
          DEPLOYMENT_REDIS_HOST: "gentle-owl-1234.upstash.io",
          REDIS_URL: "rediss://default:test-only-password@gentle-owl-1234.upstash.io:6379",
        }),
      ).not.toThrow();
    });
  });
  it("separa sesiones, índices y límites por entorno", () => {
    for (const key of ["session:123", "user-sessions:user", "hisraa:rl:login:host:ip"]) {
      expect(deploymentRedisKey(key, valid())).not.toBe(
        deploymentRedisKey(key, valid("production")),
      );
    }
  });
});
