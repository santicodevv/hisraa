import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

beforeEach(() => {
  vi.stubEnv("APP_BASE_DOMAIN", "localhost");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ruta original del portal en el proxy", () => {
  it.each(["colegio-a", "colegio-b"])(
    "sobrescribe una ruta enviada por el cliente en %s y conserva la reescritura institucional",
    (slug) => {
      const request = new NextRequest(`http://${slug}.localhost:3000/students?search=Ana`, {
        headers: {
          host: `${slug}.localhost:3000`,
          "x-hisraa-pathname": "https://otro-dominio.example/",
        },
      });
      const response = proxy(request);

      expect(response.headers.get("x-middleware-request-x-hisraa-pathname")).toBe("/students");
      expect(response.headers.get("x-middleware-request-x-tenant-slug")).toBe(slug);
      expect(new URL(response.headers.get("x-middleware-rewrite")!).pathname).toBe(
        "/school/students",
      );
    },
  );

  it("mantiene inaccesibles las rutas técnicas internas", () => {
    const response = proxy(
      new NextRequest("http://colegio-a.localhost:3000/school/students", {
        headers: { host: "colegio-a.localhost:3000" },
      }),
    );

    expect(response.status).toBe(404);
  });
});

describe("ruta /login", () => {
  it.each(["colegio-a", "admin"])("lleva al inicio de %s, donde está el login", (subdomain) => {
    vi.stubEnv("APP_BASE_DOMAIN", "hisraa.com");
    const host = `${subdomain}.hisraa.com`;
    const response = proxy(
      new NextRequest("http://10.0.0.5:3000/login?returnTo=/x", {
        headers: { host, "x-forwarded-proto": "https" },
      }),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`https://${host}/`);
  });
});

describe("redirección de www", () => {
  it("redirige www.<base> con 308 al dominio raíz conservando ruta y query", () => {
    vi.stubEnv("APP_BASE_DOMAIN", "hisraa.com");
    const response = proxy(
      new NextRequest("https://www.hisraa.com/login?x=1", {
        headers: { host: "www.hisraa.com", "x-forwarded-proto": "https" },
      }),
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://hisraa.com/login?x=1");
  });

  it("mantiene 404 para otros subdominios reservados", () => {
    vi.stubEnv("APP_BASE_DOMAIN", "hisraa.com");
    const response = proxy(
      new NextRequest("https://api.hisraa.com/", { headers: { host: "api.hisraa.com" } }),
    );
    expect(response.status).toBe(404);
  });
});
