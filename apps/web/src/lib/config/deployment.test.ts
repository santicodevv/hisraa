import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { deploymentRedisKey, validateDeploymentConfiguration } from "./deployment";

function valid(deployment = "staging"): Record<string, string> {
  return {
    NODE_ENV: "production",
    DEPLOYMENT_ENVIRONMENT: deployment,
    DEPLOYMENT_RESOURCE_PREFIX: `knorooms-${deployment}`,
    APP_BASE_DOMAIN: deployment === "staging" ? "staging.example.com" : "example.com",
    API_BASE_URL: `http://knorooms-${deployment}-api:8080`,
    REDIS_URL: `rediss://:test-only-password@knorooms-${deployment}-redis.internal:6379/0`,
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
    ["DEPLOYMENT_RESOURCE_PREFIX", "knorooms-production"],
    ["APP_BASE_DOMAIN", "example.com"],
    ["API_BASE_URL", "http://knorooms-production-api:8080"],
    ["API_BASE_URL", "https://knorooms-staging-api.evil.com"],
    ["REDIS_URL", "rediss://:secret@knorooms-production-redis.internal/0"],
    ["REDIS_URL", "redis://:secret@knorooms-staging-redis/0"],
    ["REDIS_URL", "rediss://knorooms-staging-redis/0"],
    ["REDIS_URL", "rediss://:secret@knorooms-staging-redis/1"],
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
  it("separa sesiones, índices y límites por entorno", () => {
    for (const key of ["session:123", "user-sessions:user", "knorooms:rl:login:host:ip"]) {
      expect(deploymentRedisKey(key, valid())).not.toBe(
        deploymentRedisKey(key, valid("production")),
      );
    }
  });
});
